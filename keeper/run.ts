// Flywheel keeper. `npm run keeper` (loop) or `npm run keeper -- --once`.
import "dotenv/config";
import { PublicKey } from "@solana/web3.js";
import { FlywheelEngine, settingsFromEnv } from "../src/lib/flywheel/engine";
import { getConnection, loadPlatformKeypair } from "../src/lib/server/platform";
import { PLATFORM_CONFIG } from "../src/lib/env";

async function main() {
  if (!PLATFORM_CONFIG) throw new Error("NEXT_PUBLIC_PLATFORM_CONFIG is empty. Run `npm run create-config` first.");
  const engine = new FlywheelEngine(getConnection(), loadPlatformKeypair(), new PublicKey(PLATFORM_CONFIG), settingsFromEnv());
  const once = process.argv.includes("--once");
  const interval = Number(process.env.FLYWHEEL_INTERVAL_SEC ?? 300) * 1000;
  for (;;) {
    try {
      await engine.runCycle();
    } catch (e) {
      console.error("[flywheel] cycle failed:", (e as Error).message);
    }
    if (once) break;
    await new Promise((r) => setTimeout(r, interval));
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
