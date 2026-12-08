import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { buildSwapTx } from "@/lib/server/meteora";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const b = await req.json();
    const side = b.side === "sell" ? "sell" : "buy";
    const slippageBps = Math.max(10, Math.min(Number(b.slippageBps ?? 100), 5000));
    return NextResponse.json(await buildSwapTx({ user: new PublicKey(b.user), mint: String(b.mint), side, amount: Number(b.amount), slippageBps }));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
