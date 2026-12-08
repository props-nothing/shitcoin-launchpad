// Run one flywheel cycle for a single meme: npx tsx scripts/flywheel-once.ts <mint>
import "dotenv/config";
import { PublicKey } from "@solana/web3.js";
import { getMint, TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import { getConnection, loadPlatformKeypair } from "../src/lib/server/platform";
import { FlywheelEngine, settingsFromEnv } from "../src/lib/flywheel/engine";
import { PLATFORM_CONFIG, QUOTE_MINT } from "../src/lib/env";

async function main() {
  const conn = getConnection();
  const mint = process.argv[2];
  const engine = new FlywheelEngine(conn, loadPlatformKeypair(), new PublicKey(PLATFORM_CONFIG), { ...settingsFromEnv(), minClaimRaw: 1n });
  const config = (await engine.dbc.state.getPoolConfig(new PublicKey(PLATFORM_CONFIG)))!;
  const pool = (await engine.dbc.state.getPoolByBaseMint(mint))!;
  const q0 = (await getMint(conn, new PublicKey(QUOTE_MINT), "confirmed", TOKEN_2022_PROGRAM_ID)).supply;
  const m0 = (await getMint(conn, new PublicKey(mint))).supply;
  console.log(await engine.processPool(pool.publicKey, pool.account, config));
  const q1 = (await getMint(conn, new PublicKey(QUOTE_MINT), "confirmed", TOKEN_2022_PROGRAM_ID)).supply;
  const m1 = (await getMint(conn, new PublicKey(mint))).supply;
  console.log(`meme supply ${m0} -> ${m1}; $SHITCOIN supply ${q0} -> ${q1}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
