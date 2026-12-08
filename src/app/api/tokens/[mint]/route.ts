import { NextResponse } from "next/server";
import { getToken } from "@/lib/server/meteora";
import { readLedger } from "@/lib/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const { mint } = await ctx.params;
  try {
    const token = await getToken(mint);
    if (!token) return NextResponse.json({ error: "not found" }, { status: 404 });
    const events = (await readLedger()).events.filter((e) => e.mint === mint && !e.dryRun).slice(0, 50);
    return NextResponse.json({ token, events });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
