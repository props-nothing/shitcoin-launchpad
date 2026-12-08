import { NextResponse } from "next/server";
import { Connection, PublicKey } from "@solana/web3.js";
import { MAINNET_SHITCOIN_MINT, NETWORK, RPC_URL } from "@/lib/env";
import { readLedger } from "@/lib/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Live stats of the real $SHITCOIN: supply from chain, market data from DexScreener. Cached 30s.
// pump.fun mints exactly 1B with no mint authority, so everything below 1B has been burned.
const INITIAL_SUPPLY = 1_000_000_000;
const MAINNET_RPC = NETWORK === "mainnet" ? RPC_URL : "https://api.mainnet-beta.solana.com";
let cache: { at: number; data: unknown } | null = null;

type Pair = { url: string; dexId: string; priceUsd?: string; priceChange?: { h24?: number }; marketCap?: number; fdv?: number; liquidity?: { usd?: number }; volume?: { h24?: number }; txns?: { h24?: { buys: number; sells: number } } };

export async function GET() {
  if (cache && Date.now() - cache.at < 30_000) return NextResponse.json(cache.data);
  try {
    const conn = new Connection(MAINNET_RPC, "confirmed");
    const [supplyRes, dex] = await Promise.all([
      conn.getTokenSupply(new PublicKey(MAINNET_SHITCOIN_MINT)),
      fetch(`https://api.dexscreener.com/latest/dex/tokens/${MAINNET_SHITCOIN_MINT}`, { cache: "no-store" }).then((r) => r.json()).catch(() => ({ pairs: [] })),
    ]);
    const supply = Number(supplyRes.value.uiAmountString);
    const pairs: Pair[] = dex.pairs ?? [];
    const main = [...pairs].sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))[0];
    const sum = (f: (p: Pair) => number | undefined) => pairs.reduce((a, p) => a + (f(p) ?? 0), 0);
    const priceUsd = main?.priceUsd ? Number(main.priceUsd) : null;
    const l = await readLedger();
    const platformBurnedRaw = l.events.filter((e) => !e.dryRun).reduce((a, e) => a + BigInt(e.shitcoinBurnedRaw ?? "0"), 0n);
    const data = {
      mint: MAINNET_SHITCOIN_MINT,
      initialSupply: INITIAL_SUPPLY,
      supply,
      burned: INITIAL_SUPPLY - supply,
      burnedPct: ((INITIAL_SUPPLY - supply) / INITIAL_SUPPLY) * 100,
      burnedByFlywheel: NETWORK === "mainnet" ? Number(platformBurnedRaw) / 1e6 : 0,
      priceUsd,
      marketCapUsd: priceUsd !== null ? priceUsd * supply : null,
      change24h: main?.priceChange?.h24 ?? null,
      volume24hUsd: sum((p) => p.volume?.h24),
      liquidityUsd: sum((p) => p.liquidity?.usd),
      txns24h: sum((p) => (p.txns?.h24 ? p.txns.h24.buys + p.txns.h24.sells : 0)),
      pairs: pairs.length,
      chartUrl: main?.url ?? `https://dexscreener.com/solana/${MAINNET_SHITCOIN_MINT}`,
      updatedAt: new Date().toISOString(),
    };
    cache = { at: Date.now(), data };
    return NextResponse.json(data);
  } catch (e) {
    if (cache) return NextResponse.json(cache.data);
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
