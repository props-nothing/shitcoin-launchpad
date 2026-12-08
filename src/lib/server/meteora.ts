// Server-side Meteora helpers used by the API routes. Builds unsigned transactions
// for the user's wallet to sign; the server never holds user funds.
import { Keypair, PublicKey, Transaction } from "@solana/web3.js";
import { getMint } from "@solana/spl-token";
import BN from "bn.js";
import {
  DAMM_V2_MIGRATION_FEE_ADDRESS,
  DynamicBondingCurveClient,
  SwapMode,
  deriveDammV2PoolAddress,
  deriveDbcPoolAddress,
  getCurrentPoint,
  getPriceFromSqrtPrice,
  getSwapQuoteTransferFees,
  getTokenProgram as getDbcTokenProgram,
  type PoolConfig,
} from "@meteora-ag/dynamic-bonding-curve-sdk";
import {
  CpAmm,
  SwapMode as DammSwapMode,
  getCurrentPoint as getDammCurrentPoint,
  getPriceFromSqrtPrice as getDammPrice,
  getTokenProgram as getDammTokenProgram,
} from "@meteora-ag/cp-amm-sdk";
import { PLATFORM_CONFIG, QUOTE_DECIMALS, QUOTE_MINT } from "../env";

const QD = QUOTE_DECIMALS;
const Q = 10 ** QD;
export function quoteMintKey() {
  if (!QUOTE_MINT) throw new Error("NEXT_PUBLIC_QUOTE_MINT is not set.");
  return new PublicKey(QUOTE_MINT);
}
import { getConnection } from "./platform";
import { readJson, readLedger, writeJson } from "./store";

export type TokenMeta = {
  mint: string;
  name: string;
  symbol: string;
  description: string;
  image: string;
  uri: string;
  creator: string;
  createdAt: string;
  twitter?: string;
  website?: string;
  telegram?: string;
};

const REGISTRY = "tokens.json";
export const readRegistry = () => readJson<Record<string, TokenMeta>>(REGISTRY, {});
export function registerToken(t: TokenMeta) {
  const r = readRegistry();
  r[t.mint] = t;
  writeJson(REGISTRY, r);
}

let _dbc: DynamicBondingCurveClient | null = null;
let _cp: CpAmm | null = null;
let _config: { at: number; value: PoolConfig } | null = null;
export const dbc = () => (_dbc ??= new DynamicBondingCurveClient(getConnection(), "confirmed"));
export const cpAmm = () => (_cp ??= new CpAmm(getConnection()));

export function platformConfigKey() {
  if (!PLATFORM_CONFIG) throw new Error("NEXT_PUBLIC_PLATFORM_CONFIG is not set. Run `npm run create-config`.");
  return new PublicKey(PLATFORM_CONFIG);
}

export async function platformConfig(): Promise<PoolConfig> {
  if (_config && Date.now() - _config.at < 60_000) return _config.value;
  const value = await dbc().state.getPoolConfig(platformConfigKey());
  if (!value) throw new Error("Platform config not found on chain");
  _config = { at: Date.now(), value };
  return value;
}

export type TokenView = TokenMeta & {
  pool: string;
  dammPool: string | null;
  migrated: boolean;
  progress: number; // 0..1
  priceQuote: number; // in $SHITCOIN
  marketCapQuote: number;
  quoteReserve: number;
  migrationThreshold: number;
  supply: string; // raw
  initialSupply: string; // raw
  burnedRaw: string; // initialSupply - supply
  decimals: number;
  mintRevoked: boolean; // read on chain: nobody can mint more
  freezeRevoked: boolean; // read on chain: nobody can freeze holders
  flywheel: { claimedQuote: number; buybackQuote: number; shitcoinBurned: number; burnedRaw: string; cycles: number };
};

// Short-lived cache with in-flight de-duplication, so many visitors don't hammer the RPC.
const cache = new Map<string, { at: number; p: Promise<unknown> }>();
function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.p as Promise<T>;
  const p = fn();
  cache.set(key, { at: Date.now(), p });
  p.catch(() => cache.delete(key));
  return p;
}

export function listTokens(): Promise<TokenView[]> {
  return cached("list", 10_000, listTokensUncached);
}

export function getToken(mint: string): Promise<TokenView | null> {
  return cached(`token:${mint}`, 5_000, () => getTokenUncached(mint));
}

async function listTokensUncached(): Promise<TokenView[]> {
  const pools = await dbc().state.getPoolsByConfig(platformConfigKey());
  const reg = readRegistry();
  const config = await platformConfig();
  const out = await Promise.all(
    pools.map((p) => tokenView(p.publicKey, p.account.poolState, config, reg[p.account.poolState.baseMint.toBase58()]).catch(() => null)),
  );
  return out.filter((x): x is TokenView => !!x).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function getTokenUncached(mint: string): Promise<TokenView | null> {
  const config = await platformConfig();
  const poolKey = deriveDbcPoolAddress(quoteMintKey(), new PublicKey(mint), platformConfigKey());
  const pool = await dbc().state.getPool(poolKey);
  if (!pool) return null;
  return tokenView(poolKey, pool.poolState, config, readRegistry()[mint]);
}

type PoolState = NonNullable<Awaited<ReturnType<DynamicBondingCurveClient["state"]["getPool"]>>>["poolState"];

async function tokenView(poolKey: PublicKey, ps: PoolState, config: PoolConfig, meta: TokenMeta | undefined): Promise<TokenView> {
  const conn = getConnection();
  const mint = ps.baseMint;
  const decimals = config.tokenDecimal;
  const migrated = ps.isMigrated === 1;
  let priceQuote: number;
  let dammPool: string | null = null;
  if (migrated) {
    const dp = deriveDammV2PoolAddress(DAMM_V2_MIGRATION_FEE_ADDRESS[config.migrationFeeOption], mint, quoteMintKey());
    dammPool = dp.toBase58();
    const st = await cpAmm().fetchPoolState(dp);
    const quoteIsA = st.tokenAMint.equals(quoteMintKey());
    const p = Number(getDammPrice(st.sqrtPrice, quoteIsA ? QD : decimals, quoteIsA ? decimals : QD));
    priceQuote = quoteIsA ? 1 / p : p;
  } else {
    priceQuote = Number(getPriceFromSqrtPrice(ps.sqrtPrice, decimals, QD));
  }
  const mintInfo = await getMint(conn, mint, "confirmed", getDbcTokenProgram(config.tokenType));
  const initialSupply = BigInt(config.postMigrationTokenSupply?.toString?.() ?? config.preMigrationTokenSupply.toString());
  const supply = mintInfo.supply;
  const threshold = Number(config.migrationQuoteThreshold.toString());
  const reserve = Number(ps.quoteReserve.toString());
  const totals = readLedger().totals[mint.toBase58()];
  return {
    mint: mint.toBase58(),
    name: meta?.name ?? mint.toBase58().slice(0, 4),
    symbol: meta?.symbol ?? "???",
    description: meta?.description ?? "",
    image: meta?.image ?? "",
    uri: meta?.uri ?? "",
    creator: ps.creator.toBase58(),
    createdAt: meta?.createdAt ?? new Date(0).toISOString(),
    twitter: meta?.twitter,
    website: meta?.website,
    telegram: meta?.telegram,
    pool: poolKey.toBase58(),
    dammPool,
    migrated,
    progress: migrated ? 1 : Math.min(1, threshold ? reserve / threshold : 0),
    priceQuote,
    marketCapQuote: (priceQuote * Number(supply)) / 10 ** decimals,
    quoteReserve: reserve / Q,
    migrationThreshold: threshold / Q,
    supply: supply.toString(),
    initialSupply: initialSupply.toString(),
    burnedRaw: (initialSupply > supply ? initialSupply - supply : 0n).toString(),
    decimals,
    mintRevoked: mintInfo.mintAuthority === null,
    freezeRevoked: mintInfo.freezeAuthority === null,
    flywheel: {
      claimedQuote: Number(totals?.claimedQuoteRaw ?? 0) / Q,
      buybackQuote: Number(totals?.buybackQuoteRaw ?? 0) / Q,
      shitcoinBurned: Number(totals?.shitcoinBurnedRaw ?? 0) / Q,
      burnedRaw: totals?.burnedRaw ?? "0",
      cycles: totals?.cycles ?? 0,
    },
  };
}

async function finalize(tx: Transaction, feePayer: PublicKey, signers: Keypair[] = []) {
  const { blockhash, lastValidBlockHeight } = await getConnection().getLatestBlockhash("confirmed");
  tx.feePayer = feePayer;
  tx.recentBlockhash = blockhash;
  if (signers.length) tx.partialSign(...signers);
  return {
    tx: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
    blockhash,
    lastValidBlockHeight,
  };
}

/** Launch tx: creates the mint + DBC pool (and optional first buy). Mint keypair is generated and signed here. */
export async function buildCreateTx(args: { creator: PublicKey; name: string; symbol: string; uri: string; firstBuy: number }) {
  const config = await platformConfig();
  const mint = Keypair.generate();
  const firstBuy = Math.floor(args.firstBuy * Q);
  const tx = await dbc().creator.createPoolWithFirstBuy({
    createPoolParam: {
      name: args.name,
      symbol: args.symbol,
      uri: args.uri,
      payer: args.creator,
      poolCreator: args.creator,
      config: platformConfigKey(),
      baseMint: mint.publicKey,
    },
    firstBuyParam:
      firstBuy > 0
        ? { buyer: args.creator, buyAmount: new BN(firstBuy), minimumAmountOut: new BN(0), referralTokenAccount: null }
        : undefined,
  });
  void config;
  return { mint: mint.publicKey.toBase58(), ...(await finalize(tx, args.creator, [mint])) };
}

/** Buy (SOL -> token) or sell (token -> SOL) on whichever venue is live. Amount in UI units of the input. */
export async function buildSwapTx(args: { user: PublicKey; mint: string; side: "buy" | "sell"; amount: number; slippageBps: number }) {
  const config = await platformConfig();
  const view = await getToken(args.mint);
  if (!view) throw new Error("Unknown token");
  const mint = new PublicKey(args.mint);
  const inDecimals = args.side === "buy" ? QD : config.tokenDecimal;
  const amountIn = new BN(BigInt(Math.floor(args.amount * 10 ** inDecimals)).toString());
  if (amountIn.lten(0)) throw new Error("Amount must be positive");

  if (view.migrated && view.dammPool) {
    const pool = new PublicKey(view.dammPool);
    const st = await cpAmm().fetchPoolState(pool);
    const inputMint = args.side === "buy" ? quoteMintKey() : mint;
    const outputMint = args.side === "buy" ? mint : quoteMintKey();
    const quote = cpAmm().getQuote2({
      inputTokenMint: inputMint,
      slippage: args.slippageBps / 100,
      currentPoint: await getDammCurrentPoint(getConnection(), st.activationType),
      poolState: st,
      tokenADecimal: st.tokenAMint.equals(quoteMintKey()) ? QD : config.tokenDecimal,
      tokenBDecimal: st.tokenBMint.equals(quoteMintKey()) ? QD : config.tokenDecimal,
      hasReferral: false,
      swapMode: DammSwapMode.ExactIn,
      amountIn,
    });
    const tx = await cpAmm().swap2({
      payer: args.user,
      pool,
      inputTokenMint: inputMint,
      outputTokenMint: outputMint,
      tokenAMint: st.tokenAMint,
      tokenBMint: st.tokenBMint,
      tokenAVault: st.tokenAVault,
      tokenBVault: st.tokenBVault,
      tokenAProgram: getDammTokenProgram(st.tokenAFlag),
      tokenBProgram: getDammTokenProgram(st.tokenBFlag),
      referralTokenAccount: null,
      poolState: st,
      swapMode: DammSwapMode.ExactIn,
      amountIn,
      minimumAmountOut: quote.minimumAmountOut ?? new BN(0),
    });
    return { venue: "damm-v2", expectedOut: quote.outputAmount.toString(), minOut: (quote.minimumAmountOut ?? new BN(0)).toString(), ...(await finalize(tx, args.user)) };
  }

  const poolKey = new PublicKey(view.pool);
  const pool = await dbc().state.getPool(poolKey);
  if (!pool) throw new Error("Pool not found");
  const swapBaseForQuote = args.side === "sell";
  const quote = dbc().pool.swapQuote2({
    virtualPool: pool,
    config,
    swapBaseForQuote,
    swapMode: SwapMode.PartialFill,
    amountIn,
    slippageBps: args.slippageBps,
    hasReferral: false,
    currentPoint: await getCurrentPoint(getConnection(), config.activationType),
    ...(await getSwapQuoteTransferFees(getConnection(), config, { baseMint: mint })),
  });
  const tx = await dbc().pool.swap2({
    owner: args.user,
    payer: args.user,
    pool: poolKey,
    swapBaseForQuote,
    referralTokenAccount: null,
    swapMode: SwapMode.PartialFill,
    amountIn,
    minimumAmountOut: quote.minimumAmountOut ?? new BN(0),
  });
  return { venue: "dbc", expectedOut: quote.outputAmount.toString(), minOut: (quote.minimumAmountOut ?? new BN(0)).toString(), ...(await finalize(tx, args.user)) };
}
