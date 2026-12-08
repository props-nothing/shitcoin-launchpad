import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { SITE_URL } from "@/lib/env";
import { saveUpload } from "@/lib/server/store";

export const runtime = "nodejs";
const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };

// Stores token image + metadata JSON. On Vercel they go to Blob (permanent public URLs that the
// on-chain metadata URI points at); locally they go to ./data/uploads.
export async function POST(req: Request) {
  const form = await req.formData();
  const name = String(form.get("name") ?? "").trim().slice(0, 32);
  const symbol = String(form.get("symbol") ?? "").trim().toUpperCase().slice(0, 10);
  const description = String(form.get("description") ?? "").slice(0, 1000);
  if (!name || !symbol) return NextResponse.json({ error: "Name and symbol are required" }, { status: 400 });
  const id = crypto.randomBytes(12).toString("hex");

  let image = "";
  const file = form.get("image");
  if (file && typeof file !== "string" && file.size > 0) {
    const ext = IMAGE_TYPES[file.type];
    if (!ext) return NextResponse.json({ error: "Image must be png, jpg, gif or webp" }, { status: 400 });
    if (file.size > 2 * 1024 * 1024) return NextResponse.json({ error: "Image must be under 2 MB" }, { status: 400 });
    image = await saveUpload(`img/${id}.${ext}`, Buffer.from(await file.arrayBuffer()), file.type, `${SITE_URL}/api/image/${id}.${ext}`);
  }
  const links = Object.fromEntries(
    ["twitter", "telegram", "website"].map((k) => [k, String(form.get(k) ?? "").trim()]).filter(([, v]) => v && /^https?:\/\//.test(v)),
  );
  const json = { name, symbol, description, image, ...links, extensions: links };
  const uri = await saveUpload(`meta/${id}.json`, JSON.stringify(json), "application/json", `${SITE_URL}/api/metadata/${id}`);
  return NextResponse.json({ uri, image, ...json });
}
