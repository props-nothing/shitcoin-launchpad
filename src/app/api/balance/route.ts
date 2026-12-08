import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID, getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { QUOTE_MINT } from "@/lib/env";
import { getConnection } from "@/lib/server/platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function bal(mint: PublicKey, owner: PublicKey, program: PublicKey) {
  try {
    return (await getAccount(getConnection(), getAssociatedTokenAddressSync(mint, owner, false, program), "confirmed", program)).amount.toString();
  } catch {
    return "0";
  }
}

// ?wallet=<pubkey>&mint=<meme mint, optional> -> raw balances of $SHITCOIN (Token-2022) and the meme (SPL)
export async function GET(req: Request) {
  try {
    const u = new URL(req.url);
    const owner = new PublicKey(u.searchParams.get("wallet") ?? "");
    const meme = u.searchParams.get("mint");
    const [quote, memeBal] = await Promise.all([
      bal(new PublicKey(QUOTE_MINT), owner, TOKEN_2022_PROGRAM_ID),
      meme ? bal(new PublicKey(meme), owner, TOKEN_PROGRAM_ID) : Promise.resolve("0"),
    ]);
    return NextResponse.json({ quote, meme: memeBal });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
