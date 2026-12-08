import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { buildCreateTx, registerToken } from "@/lib/server/meteora";
import { SITE_URL } from "@/lib/env";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const b = await req.json();
    const creator = new PublicKey(b.creator);
    const uri = String(b.uri ?? "");
    if (!uri.startsWith(`${SITE_URL}/api/metadata/`)) throw new Error("Upload metadata first");
    const firstBuy = Math.max(0, Math.min(Number(b.firstBuy ?? 0), 100_000_000));
    const built = await buildCreateTx({ creator, name: String(b.name).slice(0, 32), symbol: String(b.symbol).slice(0, 10), uri, firstBuy });
    registerToken({
      mint: built.mint,
      name: String(b.name).slice(0, 32),
      symbol: String(b.symbol).slice(0, 10),
      description: String(b.description ?? "").slice(0, 1000),
      image: String(b.image ?? ""),
      uri,
      creator: creator.toBase58(),
      createdAt: new Date().toISOString(),
      twitter: b.twitter || undefined,
      telegram: b.telegram || undefined,
      website: b.website || undefined,
    });
    return NextResponse.json(built);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
