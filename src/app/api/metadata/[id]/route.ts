import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[a-f0-9]{24}$/.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const f = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "data", "uploads", `${id}.json`);
  if (!fs.existsSync(f)) return NextResponse.json({ error: "not found" }, { status: 404 });
  return new NextResponse(fs.readFileSync(f), { headers: { "content-type": "application/json", "cache-control": "public, max-age=31536000, immutable" } });
}
