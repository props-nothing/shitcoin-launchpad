// Server/keeper only: loads the platform wallet. Never import this from client components.
// Vercel: set PLATFORM_KEYPAIR (Sensitive) to the wallet's secret key, either the JSON byte array
// from the key file or a base58 string. Locally: PLATFORM_KEYPAIR_PATH points at the key file.
import fs from "node:fs";
import path from "node:path";
import bs58 from "bs58";
import { Connection, Keypair } from "@solana/web3.js";
import { RPC_URL } from "../env";

export function loadPlatformKeypair(): Keypair {
  const inline = process.env.PLATFORM_KEYPAIR?.trim();
  if (inline) {
    const bytes = inline.startsWith("[") ? Uint8Array.from(JSON.parse(inline)) : bs58.decode(inline);
    return Keypair.fromSecretKey(bytes);
  }
  const p = path.resolve(/*turbopackIgnore: true*/ process.env.PLATFORM_KEYPAIR_PATH ?? "./keeper/.keys/platform.json");
  if (!fs.existsSync(p)) {
    throw new Error(`Platform keypair not found. Set PLATFORM_KEYPAIR, or point PLATFORM_KEYPAIR_PATH at your wallet file (now ${p}).`);
  }
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(p, "utf8"))));
}

export function getConnection() {
  return new Connection(RPC_URL, "confirmed");
}
