// Tiny JSON-file store. Good enough for devnet / a single keeper process.
// Swap for Postgres/SQLite before running at scale on mainnet.
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.resolve(process.cwd(), "data");

function file(name: string) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  return path.join(DATA_DIR, name);
}

export function readJson<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file(name), "utf8")) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(name: string, value: unknown) {
  const f = file(name);
  const tmp = `${f}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, f);
}

export type FlywheelEvent = {
  time: string;
  mint: string;
  pool: string;
  venue: "dbc" | "damm-v2";
  /** All amounts are raw token units. Quote = $SHITCOIN. */
  claimedQuoteRaw: string;
  claimedBaseRaw: string;
  buybackQuoteRaw: string;
  shitcoinBurnedRaw: string;
  boughtRaw: string;
  burnedRaw: string;
  signatures: string[];
  dryRun: boolean;
};

export type FlywheelTotals = { claimedQuoteRaw: string; buybackQuoteRaw: string; shitcoinBurnedRaw: string; burnedRaw: string; cycles: number };
export type FlywheelLedger = { events: FlywheelEvent[]; totals: Record<string, FlywheelTotals> };

export const LEDGER_FILE = "flywheel.json";

export function readLedger(): FlywheelLedger {
  return readJson<FlywheelLedger>(LEDGER_FILE, { events: [], totals: {} });
}

const add = (a: string, b: string) => (BigInt(a) + BigInt(b)).toString();

export function appendFlywheelEvent(e: FlywheelEvent) {
  const l = readLedger();
  l.events.unshift(e);
  l.events = l.events.slice(0, 2000);
  if (!e.dryRun) {
    const t = (l.totals[e.mint] ??= { claimedQuoteRaw: "0", buybackQuoteRaw: "0", shitcoinBurnedRaw: "0", burnedRaw: "0", cycles: 0 });
    t.claimedQuoteRaw = add(t.claimedQuoteRaw, e.claimedQuoteRaw);
    t.buybackQuoteRaw = add(t.buybackQuoteRaw, e.buybackQuoteRaw);
    t.shitcoinBurnedRaw = add(t.shitcoinBurnedRaw, e.shitcoinBurnedRaw);
    t.burnedRaw = add(t.burnedRaw, e.burnedRaw);
    t.cycles += 1;
  }
  writeJson(LEDGER_FILE, l);
}
