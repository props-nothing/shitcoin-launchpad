// Server/keeper only: loads the platform wallet. Never import this from client components.
import fs from "node:fs";
import path from "node:path";
import { Connection, Keypair } from "@solana/web3.js";
import { RPC_URL } from "../env";

export function loadPlatformKeypair(): Keypair {
  const p = path.resolve(process.env.PLATFORM_KEYPAIR_PATH ?? "./keeper/.keys/platform.json");
  if (!fs.existsSync(p)) {
    throw new Error(`Platform keypair not found at ${p}. Run \`npm run setup\` first (devnet) or point PLATFORM_KEYPAIR_PATH at your wallet file.`);
  }
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(p, "utf8"))));
}

export function getConnection() {
  return new Connection(RPC_URL, "confirmed");
}
