import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { SITE_URL } from "@/lib/env";

export const runtime = "nodejs";
const UPLOADS = path.resolve(process.cwd(), "data", "uploads");
const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };

// Stores token metadata JSON + image locally (devnet). For mainnet, swap this for IPFS/Arweave
// so the on-chain URI does not depend on this server staying up.
export async function POST(req: Request) {
  const form = await req.formData();
  const name = String(form.get("name") ?? "").trim().slice(0, 32);
  const symbol = String(form.get("symbol") ?? "").trim().toUpperCase().slice(0, 10);
  const description = String(form.get("description") ?? "").slice(0, 1000);
  if (!name || !symbol) return NextResponse.json({ error: "Name and symbol are required" }, { status: 400 });
  const id = crypto.randomBytes(12).toString("hex");
  fs.mkdirSync(UPLOADS, { recursive: true });

  let image = "";
  const file = form.get("image");
  if (file && typeof file !== "string" && file.size > 0) {
    const ext = IMAGE_TYPES[file.type];
    if (!ext) return NextResponse.json({ error: "Image must be png, jpg, gif or webp" }, { status: 400 });
    if (file.size > 2 * 1024 * 1024) return NextResponse.json({ error: "Image must be under 2 MB" }, { status: 400 });
    fs.writeFileSync(path.join(UPLOADS, `${id}.${ext}`), Buffer.from(await file.arrayBuffer()));
    image = `${SITE_URL}/api/image/${id}.${ext}`;
  }
  const links = Object.fromEntries(
    ["twitter", "telegram", "website"].map((k) => [k, String(form.get(k) ?? "").trim()]).filter(([, v]) => v && /^https?:\/\//.test(v)),
  );
  const json = { name, symbol, description, image, ...links, extensions: links };
  fs.writeFileSync(path.join(UPLOADS, `${id}.json`), JSON.stringify(json));
  return NextResponse.json({ uri: `${SITE_URL}/api/metadata/${id}`, image, ...json });
}
