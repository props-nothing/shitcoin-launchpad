// End-to-end devnet test of the $SHITCOIN loop:
//   launch meme (paired to $SHITCOIN, with dev buy) -> trades generate $SHITCOIN fees
//   -> flywheel claims, burns part as $SHITCOIN, buys back the meme with the rest, burns it.
// Pass --migrate to push the curve to graduation and test DAMM v2 + LP-fee claims too.
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import {
  TOKEN_2022_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAccount,
  getAssociatedTokenAddressSync,
  getMint,
} from "@solana/spl-token";
import { getConnection, loadPlatformKeypair } from "../src/lib/server/platform";
import { buildCreateTx, buildSwapTx, getToken, registerToken } from "../src/lib/server/meteora";
import { FlywheelEngine, settingsFromEnv } from "../src/lib/flywheel/engine";
import { PLATFORM_CONFIG, QUOTE_MINT } from "../src/lib/env";

const conn = getConnection();
const Q = 1e6;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function signSend(b64: string, signer: Keypair) {
  const tx = Transaction.from(Buffer.from(b64, "base64"));
  tx.partialSign(signer);
  const sig = await conn.sendRawTransaction(tx.serialize());
  await conn.confirmTransaction(sig, "confirmed");
  return sig;
}

async function main() {
  const platform = loadPlatformKeypair();
  const quoteMint = new PublicKey(QUOTE_MINT);
  const traderPath = path.resolve("keeper/.keys/e2e-trader.json");
  if (!fs.existsSync(traderPath)) fs.writeFileSync(traderPath, JSON.stringify(Array.from(Keypair.generate().secretKey)));
  const trader = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(traderPath, "utf8"))));
  const migrate = process.argv.includes("--migrate");

  // fund trader: a little SOL for fees, plenty of devnet $SHITCOIN
  if ((await conn.getBalance(trader.publicKey)) < 0.08 * LAMPORTS_PER_SOL) {
    await sendAndConfirmTransaction(conn, new Transaction().add(SystemProgram.transfer({ fromPubkey: platform.publicKey, toPubkey: trader.publicKey, lamports: 0.1 * LAMPORTS_PER_SOL })), [platform]);
  }
  const fromAta = getAssociatedTokenAddressSync(quoteMint, platform.publicKey, false, TOKEN_2022_PROGRAM_ID);
  const toAta = getAssociatedTokenAddressSync(quoteMint, trader.publicKey, false, TOKEN_2022_PROGRAM_ID);
  const want = BigInt((migrate ? 250_000 : 30_000) * Q);
  await sendAndConfirmTransaction(conn, new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(platform.publicKey, toAta, trader.publicKey, quoteMint, TOKEN_2022_PROGRAM_ID),
    createTransferCheckedInstruction(fromAta, quoteMint, toAta, platform.publicKey, want, 6, [], TOKEN_2022_PROGRAM_ID),
  ), [platform]);
  console.log(`trader ${trader.publicKey.toBase58()}: ${(await conn.getBalance(trader.publicKey)) / LAMPORTS_PER_SOL} SOL, ${Number((await getAccount(conn, toAta, "confirmed", TOKEN_2022_PROGRAM_ID)).amount) / Q} $SHITCOIN`);

  // 1. launch with a dev buy of 1,000 $SHITCOIN
  const built = await buildCreateTx({ creator: trader.publicKey, name: "Tamed Doge", symbol: "TDOGE", uri: "https://example.com/tdoge.json", firstBuy: 1000 });
  console.log(`launch: ${await signSend(built.tx, trader)}  mint ${built.mint}`);
  await registerToken({ mint: built.mint, name: "Tamed Doge", symbol: "TDOGE", description: "e2e test meme, paired to $SHITCOIN", image: "", uri: "", creator: trader.publicKey.toBase58(), createdAt: new Date().toISOString() });

  // 2. trades
  if (!migrate) {
    for (const amt of [5000, 3000]) {
      const b = await buildSwapTx({ user: trader.publicKey, mint: built.mint, side: "buy", amount: amt, slippageBps: 1000 });
      console.log(`buy ${amt} $SHITCOIN: ${await signSend(b.tx, trader)}`);
    }
    const memeAta = getAssociatedTokenAddressSync(new PublicKey(built.mint), trader.publicKey);
    const bal = (await getAccount(conn, memeAta)).amount;
    const sellUi = Number(bal / 3n) / 1e6;
    const s = await buildSwapTx({ user: trader.publicKey, mint: built.mint, side: "sell", amount: sellUi, slippageBps: 1000 });
    console.log(`sell ${sellUi.toFixed(0)} TDOGE: ${await signSend(s.tx, trader)}`);
  } else {
    for (let i = 0; i < 12; i++) {
      await sleep(1500);
      const v = await getToken(built.mint);
      if (!v || v.progress >= 1) break;
      const amt = Math.max(1000, Math.ceil((v.migrationThreshold - v.quoteReserve) * 1.05));
      const b = await buildSwapTx({ user: trader.publicKey, mint: built.mint, side: "buy", amount: Math.min(amt, 60_000), slippageBps: 2000 });
      console.log(`buy ${Math.min(amt, 60_000)} $SHITCOIN (curve ${(v.progress * 100).toFixed(1)}%): ${await signSend(b.tx, trader)}`);
    }
  }

  // 3. flywheel
  const mintPk = new PublicKey(built.mint);
  const supply = async () => [(await getMint(conn, mintPk)).supply, (await getMint(conn, quoteMint, "confirmed", TOKEN_2022_PROGRAM_ID)).supply];
  const [m0, q0] = await supply();
  const engine = new FlywheelEngine(conn, platform, new PublicKey(PLATFORM_CONFIG), { ...settingsFromEnv(), minClaimRaw: 1n });
  const config = (await engine.dbc.state.getPoolConfig(new PublicKey(PLATFORM_CONFIG)))!;
  const pool = (await engine.dbc.state.getPoolByBaseMint(built.mint))!;
  console.log("flywheel event:", await engine.processPool(pool.publicKey, pool.account, config));
  if (migrate) {
    await sleep(3000);
    const b = await buildSwapTx({ user: trader.publicKey, mint: built.mint, side: "buy", amount: 20_000, slippageBps: 1000 });
    console.log(`post-migration ${b.venue} buy: ${await signSend(b.tx, trader)}`);
    const p2 = (await engine.dbc.state.getPoolByBaseMint(built.mint))!;
    console.log("flywheel event (post-migration):", await engine.processPool(p2.publicKey, p2.account, config));
  }
  const [m1, q1] = await supply();
  console.log(`meme supply ${m0} -> ${m1} (burned ${m0 - m1} raw)`);
  console.log(`$SHITCOIN supply ${q0} -> ${q1} (burned ${Number(q0 - q1) / Q})`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
