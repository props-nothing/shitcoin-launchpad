import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { FlywheelEngine, settingsFromEnv } from "@/lib/flywheel/engine";
import { getConnection, loadPlatformKeypair } from "@/lib/server/platform";
import { PLATFORM_CONFIG } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// One flywheel cycle: claim fees on every meme, burn them as $SHITCOIN.
// Called by Vercel Cron (sends `Authorization: Bearer $CRON_SECRET`) or any scheduler that sends the same header.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!PLATFORM_CONFIG) return NextResponse.json({ error: "NEXT_PUBLIC_PLATFORM_CONFIG is not set" }, { status: 500 });
  const started = Date.now();
  try {
    const engine = new FlywheelEngine(getConnection(), loadPlatformKeypair(), new PublicKey(PLATFORM_CONFIG), settingsFromEnv());
    const events = await engine.runCycle();
    return NextResponse.json({
      ok: true,
      ms: Date.now() - started,
      turned: events.length,
      shitcoinBurnedRaw: events.reduce((a, e) => a + BigInt(e.shitcoinBurnedRaw), 0n).toString(),
      dryRun: events.some((e) => e.dryRun),
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
