import { NextResponse } from "next/server";
import { readLedger } from "@/lib/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const l = await readLedger();
  const live = l.events.filter((e) => !e.dryRun);
  const sum = (k: "claimedQuoteRaw" | "buybackQuoteRaw" | "shitcoinBurnedRaw") => live.reduce((a, e) => a + BigInt(e[k]), 0n);
  return NextResponse.json({
    claimedQuoteRaw: sum("claimedQuoteRaw").toString(),
    shitcoinBurnedRaw: sum("shitcoinBurnedRaw").toString(),
    buybackQuoteRaw: sum("buybackQuoteRaw").toString(),
    tokensTurned: Object.keys(l.totals).length,
    cycles: live.length,
    recent: live.slice(0, 25),
  });
}
