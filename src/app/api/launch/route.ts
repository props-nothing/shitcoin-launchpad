import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { buildCreateTx, registerToken } from "@/lib/server/meteora";
import { SITE_URL } from "@/lib/env";

export const runtime = "nodejs";

// Only accept metadata this site uploaded: our own /api/metadata route, or our Blob store's meta/ folder.
function isOurMetadataUri(uri: string) {
  if (uri.startsWith(`${SITE_URL}/api/metadata/`)) return true;
  try {
    const u = new URL(uri);
    return u.protocol === "https:" && u.hostname.endsWith(".public.blob.vercel-storage.com") && /^\/meta\/[a-f0-9]{24}\.json$/.test(u.pathname);
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  try {
    const b = await req.json();
    const creator = new PublicKey(b.creator);
    const uri = String(b.uri ?? "");
    if (!isOurMetadataUri(uri)) throw new Error("Upload metadata first");
    const firstBuy = Math.max(0, Math.min(Number(b.firstBuy ?? 0), 100_000_000));
    const built = await buildCreateTx({ creator, name: String(b.name).slice(0, 32), symbol: String(b.symbol).slice(0, 10), uri, firstBuy });
    await registerToken({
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
