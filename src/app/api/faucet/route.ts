import { NextResponse } from "next/server";
import { PublicKey, Transaction } from "@solana/web3.js";
import {
  TOKEN_2022_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { NETWORK, QUOTE_DECIMALS, QUOTE_MINT } from "@/lib/env";
import { getConnection, loadPlatformKeypair } from "@/lib/server/platform";

export const runtime = "nodejs";
const DRIP = 250_000; // test $SHITCOIN per request
const last = new Map<string, number>();

// Devnet only: mints test $SHITCOIN (the devnet stand-in) to a wallet so people can try the launchpad.
export async function POST(req: Request) {
  if (NETWORK === "mainnet") return NextResponse.json({ error: "Faucet is devnet only" }, { status: 404 });
  try {
    const { wallet } = await req.json();
    const owner = new PublicKey(wallet);
    const k = owner.toBase58();
    if (Date.now() - (last.get(k) ?? 0) < 60_000) throw new Error("One drip per minute, degen.");
    last.set(k, Date.now());
    const platform = loadPlatformKeypair();
    const mint = new PublicKey(QUOTE_MINT);
    const ata = getAssociatedTokenAddressSync(mint, owner, false, TOKEN_2022_PROGRAM_ID);
    const conn = getConnection();
    const tx = new Transaction().add(
      createAssociatedTokenAccountIdempotentInstruction(platform.publicKey, ata, owner, mint, TOKEN_2022_PROGRAM_ID),
      createMintToInstruction(mint, ata, platform.publicKey, BigInt(DRIP) * 10n ** BigInt(QUOTE_DECIMALS), [], TOKEN_2022_PROGRAM_ID),
    );
    const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash();
    tx.feePayer = platform.publicKey;
    tx.recentBlockhash = blockhash;
    tx.sign(platform);
    const sig = await conn.sendRawTransaction(tx.serialize());
    await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
    return NextResponse.json({ amount: DRIP, signature: sig });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
