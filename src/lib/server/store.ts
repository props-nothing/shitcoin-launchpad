// Persistence for the token registry, the flywheel ledger and uploaded images/metadata.
// Production (Vercel): Upstash Redis + Vercel Blob, picked automatically when their env vars exist.
// Local/dev: JSON files and uploads under ./data.
import fs from "node:fs";
import path from "node:path";
import { Redis } from "@upstash/redis";
import { put } from "@vercel/blob";

// ---------- backends ----------
const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = REDIS_URL && REDIS_TOKEN ? new Redis({ url: REDIS_URL, token: REDIS_TOKEN }) : null;
export const useBlob = !!process.env.BLOB_READ_WRITE_TOKEN;
const PREFIX = `lp:${process.env.NEXT_PUBLIC_NETWORK ?? "devnet"}:`;

const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "data");
function file(name: string) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  return path.join(DATA_DIR, name);
}
function readJson<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file(name), "utf8")) as T;
  } catch {
    return fallback;
  }
}
function writeJson(name: string, value: unknown) {
  const f = file(name);
  fs.writeFileSync(`${f}.tmp`, JSON.stringify(value, null, 2));
  fs.renameSync(`${f}.tmp`, f);
}

// ---------- token registry (off-chain extras: description, socials, creation time) ----------
export type TokenMeta = {
  mint: string;
  name: string;
  symbol: string;
  description: string;
  image: string;
  uri: string;
  creator: string;
  createdAt: string;
  twitter?: string;
  website?: string;
  telegram?: string;
};

export async function readRegistry(): Promise<Record<string, TokenMeta>> {
  if (!redis) return readJson<Record<string, TokenMeta>>("tokens.json", {});
  return ((await redis.hgetall<Record<string, TokenMeta>>(PREFIX + "tokens")) ?? {}) as Record<string, TokenMeta>;
}

export async function registerToken(t: TokenMeta) {
  if (!redis) {
    const r = readJson<Record<string, TokenMeta>>("tokens.json", {});
    r[t.mint] = t;
    return writeJson("tokens.json", r);
  }
  await redis.hset(PREFIX + "tokens", { [t.mint]: t });
}

// ---------- flywheel ledger ----------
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

const MAX_EVENTS = 2000;
const add = (a: string, b: string) => (BigInt(a) + BigInt(b)).toString();
const emptyTotals = (): FlywheelTotals => ({ claimedQuoteRaw: "0", buybackQuoteRaw: "0", shitcoinBurnedRaw: "0", burnedRaw: "0", cycles: 0 });
function addTo(t: FlywheelTotals, e: FlywheelEvent) {
  t.claimedQuoteRaw = add(t.claimedQuoteRaw, e.claimedQuoteRaw);
  t.buybackQuoteRaw = add(t.buybackQuoteRaw, e.buybackQuoteRaw);
  t.shitcoinBurnedRaw = add(t.shitcoinBurnedRaw, e.shitcoinBurnedRaw);
  t.burnedRaw = add(t.burnedRaw, e.burnedRaw);
  t.cycles += 1;
  return t;
}

export async function readLedger(): Promise<FlywheelLedger> {
  if (!redis) return readJson<FlywheelLedger>("flywheel.json", { events: [], totals: {} });
  const [events, totals] = await Promise.all([
    redis.lrange<FlywheelEvent>(PREFIX + "fw:events", 0, 499),
    redis.hgetall<Record<string, FlywheelTotals>>(PREFIX + "fw:totals"),
  ]);
  return { events: events ?? [], totals: (totals ?? {}) as Record<string, FlywheelTotals> };
}

export async function appendFlywheelEvent(e: FlywheelEvent) {
  if (!redis) {
    const l = readJson<FlywheelLedger>("flywheel.json", { events: [], totals: {} });
    l.events.unshift(e);
    l.events = l.events.slice(0, MAX_EVENTS);
    if (!e.dryRun) addTo((l.totals[e.mint] ??= emptyTotals()), e);
    return writeJson("flywheel.json", l);
  }
  await redis.lpush(PREFIX + "fw:events", e);
  await redis.ltrim(PREFIX + "fw:events", 0, MAX_EVENTS - 1);
  if (!e.dryRun) {
    const cur = (await redis.hget<FlywheelTotals>(PREFIX + "fw:totals", e.mint)) ?? emptyTotals();
    await redis.hset(PREFIX + "fw:totals", { [e.mint]: addTo(cur, e) });
  }
}

// ---------- uploads (token image + metadata JSON) ----------
/** Saves a file and returns its public URL. Blob in production, ./data/uploads locally (served by /api/image and /api/metadata). */
export async function saveUpload(name: string, body: Buffer | string, contentType: string, localUrl: string): Promise<string> {
  if (useBlob) {
    const blob = await put(name, body, { access: "public", contentType, addRandomSuffix: false, cacheControlMaxAge: 31536000 });
    return blob.url;
  }
  const dir = path.join(DATA_DIR, "uploads");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, path.basename(name)), body);
  return localUrl;
}
