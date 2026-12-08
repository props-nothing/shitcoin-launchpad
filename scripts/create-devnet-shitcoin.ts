// Devnet only: creates a stand-in for $SHITCOIN (mainnet 26fF1MMy3w1m2VniEcGDX1W9a2bUG412LsSWgERQpump)
// with the same shape: Token-2022, 6 decimals, MetadataPointer + TokenMetadata extensions, no transfer fee,
// no freeze authority. Unlike mainnet it keeps a mint authority (the platform wallet) so the devnet faucet works.
import "dotenv/config";
import fs from "node:fs";
import { Keypair, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import {
  ExtensionType,
  LENGTH_SIZE,
  TOKEN_2022_PROGRAM_ID,
  TYPE_SIZE,
  createAssociatedTokenAccountIdempotentInstruction,
  createInitializeMetadataPointerInstruction,
  createInitializeMintInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
  getMintLen,
} from "@solana/spl-token";
import { createInitializeInstruction, pack, type TokenMetadata } from "@solana/spl-token-metadata";
import { getConnection, loadPlatformKeypair } from "../src/lib/server/platform";
import { NETWORK } from "../src/lib/env";

async function main() {
  if (NETWORK === "mainnet") throw new Error("Mainnet uses the real $SHITCOIN mint; this script is devnet only.");
  const conn = getConnection();
  const platform = loadPlatformKeypair();
  const mint = Keypair.generate();
  const metadata: TokenMetadata = {
    mint: mint.publicKey,
    updateAuthority: platform.publicKey,
    name: "Shitcoin (devnet)",
    symbol: "SHITCOIN",
    uri: "",
    additionalMetadata: [],
  };
  const mintLen = getMintLen([ExtensionType.MetadataPointer]);
  const metaLen = TYPE_SIZE + LENGTH_SIZE + pack(metadata).length;
  const lamports = await conn.getMinimumBalanceForRentExemption(mintLen + metaLen);
  const ata = getAssociatedTokenAddressSync(mint.publicKey, platform.publicKey, false, TOKEN_2022_PROGRAM_ID);
  const tx = new Transaction().add(
    SystemProgram.createAccount({ fromPubkey: platform.publicKey, newAccountPubkey: mint.publicKey, space: mintLen, lamports, programId: TOKEN_2022_PROGRAM_ID }),
    createInitializeMetadataPointerInstruction(mint.publicKey, platform.publicKey, mint.publicKey, TOKEN_2022_PROGRAM_ID),
    createInitializeMintInstruction(mint.publicKey, 6, platform.publicKey, null, TOKEN_2022_PROGRAM_ID),
    createInitializeInstruction({
      programId: TOKEN_2022_PROGRAM_ID,
      metadata: mint.publicKey,
      updateAuthority: platform.publicKey,
      mint: mint.publicKey,
      mintAuthority: platform.publicKey,
      name: metadata.name,
      symbol: metadata.symbol,
      uri: metadata.uri,
    }),
    createAssociatedTokenAccountIdempotentInstruction(platform.publicKey, ata, platform.publicKey, mint.publicKey, TOKEN_2022_PROGRAM_ID),
    createMintToInstruction(mint.publicKey, ata, platform.publicKey, 100_000_000n * 10n ** 6n, [], TOKEN_2022_PROGRAM_ID),
  );
  const sig = await sendAndConfirmTransaction(conn, tx, [platform, mint], { commitment: "confirmed" });
  console.log(`Devnet $SHITCOIN stand-in: ${mint.publicKey.toBase58()}\ntx: ${sig}`);
  const env = fs.readFileSync(".env", "utf8");
  fs.writeFileSync(
    ".env",
    /^NEXT_PUBLIC_QUOTE_MINT=/m.test(env)
      ? env.replace(/^NEXT_PUBLIC_QUOTE_MINT=.*$/m, `NEXT_PUBLIC_QUOTE_MINT=${mint.publicKey.toBase58()}`)
      : env + `\nNEXT_PUBLIC_QUOTE_MINT=${mint.publicKey.toBase58()}\n`,
  );
  console.log("Wrote NEXT_PUBLIC_QUOTE_MINT to .env");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
