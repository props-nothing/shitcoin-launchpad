// Devnet bootstrap: creates the platform keypair (if missing) and airdrops devnet SOL.
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { Keypair, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { getConnection } from "../src/lib/server/platform";
import { NETWORK } from "../src/lib/env";

async function main() {
  const p = path.resolve(process.env.PLATFORM_KEYPAIR_PATH ?? "./keeper/.keys/platform.json");
  if (!fs.existsSync(p)) {
    if (NETWORK === "mainnet") throw new Error("Refusing to generate a mainnet platform key. Provide your own wallet file via PLATFORM_KEYPAIR_PATH.");
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(Array.from(Keypair.generate().secretKey)));
    console.log(`Created platform keypair at ${p}`);
  }
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(p, "utf8"))));
  const conn = getConnection();
  console.log(`Platform wallet: ${kp.publicKey.toBase58()}`);
  if (NETWORK !== "mainnet") {
    try {
      const sig = await conn.requestAirdrop(kp.publicKey, 2 * LAMPORTS_PER_SOL);
      await conn.confirmTransaction(sig, "confirmed");
      console.log("Airdropped 2 devnet SOL");
    } catch (e) {
      console.log(`Airdrop failed (${(e as Error).message}). Use https://faucet.solana.com for the address above.`);
    }
  }
  console.log(`Balance: ${(await conn.getBalance(kp.publicKey)) / LAMPORTS_PER_SOL} SOL`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
