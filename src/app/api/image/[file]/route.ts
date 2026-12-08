import fs from "node:fs";
import path from "node:path";

export const runtime = "nodejs";
const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", gif: "image/gif", webp: "image/webp" };

export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const m = /^([a-f0-9]{24})\.(png|jpg|gif|webp)$/.exec(file);
  const f = m && path.resolve(/*turbopackIgnore: true*/ process.cwd(), "data", "uploads", file);
  if (!m || !f || !fs.existsSync(f)) return new Response("not found", { status: 404 });
  return new Response(fs.readFileSync(f), { headers: { "content-type": TYPES[m[2]], "cache-control": "public, max-age=31536000, immutable" } });
}
