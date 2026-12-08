# Launchpad — Meteora launches with a buyback-and-burn flywheel

Anyone can launch a token on a Meteora **Dynamic Bonding Curve**. When the curve fills it graduates to a
**DAMM v2** pool. The platform wallet is the fee claimer of every pool, and a keeper turns those fees into
**buybacks of the same token, which are then burned**. See [PLAN.md](PLAN.md) for the design and research.

## Layout

| Path | What |
|---|---|
| `src/app` | Next.js web app: token list, launch form, token page with buy/sell, flywheel dashboard |
| `src/app/api` | Builds unsigned transactions for the user's wallet; stores metadata (devnet) |
| `src/lib/flywheel/engine.ts` | The flywheel: claim → (migrate) → claim LP fees → buy back → burn |
| `keeper/run.ts` | Runs the flywheel on an interval |
| `scripts/` | `setup` (devnet wallet), `create-config` (platform DBC config), `e2e-devnet` |
| `data/` | Local JSON store: token registry, flywheel ledger, uploaded metadata (gitignored) |

## Run it on devnet

```powershell
npm install
copy .env.example .env
npm run setup            # creates keeper/.keys/platform.json; fund it at https://faucet.solana.com (devnet)
npm run create-config    # creates the platform DBC config and writes its address into .env
npm run dev              # web app on http://localhost:3000 (set your wallet to devnet)
npm run keeper           # flywheel loop (or: npm run keeper -- --once)
npm run e2e:devnet       # launch -> trade -> flywheel, all scripted (add -- --migrate for graduation)
```

## $SHITCOIN pairing

Every meme is paired to $SHITCOIN (mainnet mint `26fF1MMy3w1m2VniEcGDX1W9a2bUG412LsSWgERQpump`, Token-2022,
6 decimals, mint and freeze authority revoked, no transfer fee). Its extensions (MetadataPointer, TokenMetadata)
are on Meteora's permissionless list, so DBC accepts it as quote without a token badge.

$SHITCOIN does not exist on devnet, so devnet uses a stand-in Token-2022 mint created by
`npm run devnet-shitcoin` (set as `NEXT_PUBLIC_QUOTE_MINT`). The site has a devnet-only faucet
("Get test $SHITCOIN", 250,000 per drip). On mainnet leave `NEXT_PUBLIC_QUOTE_MINT` empty to use the real mint.

## Platform economics (set in `scripts/create-config.ts`)

- $SHITCOIN-quoted curve, 1B supply, 6 decimals, immutable token metadata, mint and freeze authority revoked.
- Anti-snipe fee: 25% decaying to 1% over the first 60 seconds, plus dynamic (volatility) fee.
- Fees are collected in $SHITCOIN. Creator share of trading fees: 0%. Meteora keeps its protocol share; the
  rest goes to the platform wallet (fee claimer).
- After graduation: DAMM v2 pool with a 1% fee; 100% of the LP goes to the platform, permanently locked.
  Its fees are claimed by the keeper too.
- Flywheel split of every claimed fee:
  - `FLYWHEEL_SHITCOIN_BURN_BPS` (default 10000 = 100%, Wichy's choice 2026-12-08) is burned straight from $SHITCOIN supply.
  - Any rest buys back that meme on its own pool and burns it. Meme-side LP fees are always burned.
  - `FLYWHEEL_BUYBACK_BPS` (default 10000 = 100%) is the share of claimed fees that enters the flywheel at all.
- Curve sizes are in $SHITCOIN (`CURVE_INITIAL_MARKET_CAP`, `CURVE_MIGRATION_MARKET_CAP`).

Changing economics means creating a new config (`npm run create-config`); existing tokens keep theirs.

## Deploying on Coolify (shitcoinpad.fun, recommended)

Create a **Docker Compose** resource from this repo (`docker-compose.yaml`). It runs two services from one image:
`web` (the site, port 3000, domain `https://shitcoinpad.fun`) and `keeper` (the flywheel loop). Both share the
`launchpad-data` volume, where the token list, burn history and uploaded images live, so back that volume up.

Variables to set in Coolify: `NEXT_PUBLIC_PLATFORM_CONFIG=jj4S4ojHHRuExWPWPrzHykvvEzu2zGyy8GbPkVEYwPk`,
`NEXT_PUBLIC_RPC_URL` (paid RPC), `PLATFORM_KEYPAIR` (contents of `keeper/.keys/mainnet-platform.json`, keep it secret),
and optionally the `FLYWHEEL_*` values (defaults: 100% $SHITCOIN burn, dry run on). Set `FLYWHEEL_DRY_RUN=false` to go live.

## Deploying on Vercel (alternative)

1. Push this repo to GitHub and import it in Vercel (framework: Next.js, no build settings to change).
2. Vercel > Storage: add a **Blob** store and an **Upstash Redis** store and connect both to the project.
   They set `BLOB_READ_WRITE_TOKEN`, `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
3. Environment variables (Production):
   - `NEXT_PUBLIC_NETWORK=mainnet`
   - `NEXT_PUBLIC_SITE_URL=https://shitcoinpad.fun`
   - `NEXT_PUBLIC_PLATFORM_CONFIG=jj4S4ojHHRuExWPWPrzHykvvEzu2zGyy8GbPkVEYwPk`
   - `NEXT_PUBLIC_RPC_URL=` your paid RPC (restrict its key to shitcoinpad.fun; it is visible in the browser)
   - `PLATFORM_KEYPAIR=` contents of `keeper/.keys/mainnet-platform.json`, marked **Sensitive**
   - `CRON_SECRET=` a long random string
   - `FLYWHEEL_SHITCOIN_BURN_BPS=10000`, `FLYWHEEL_MIN_CLAIM=100000`, `FLYWHEEL_SLIPPAGE_BPS=300`,
     `FLYWHEEL_AUTO_MIGRATE=true`, `FLYWHEEL_DRY_RUN=true` (set `false` to go live)
4. Domains: add `shitcoinpad.fun`.
5. Flywheel schedule: `GET /api/cron/flywheel` with header `Authorization: Bearer <CRON_SECRET>` runs one cycle.
   - Vercel Pro: add to `vercel.json`: `{ "crons": [{ "path": "/api/cron/flywheel", "schedule": "*/5 * * * *" }] }`.
   - Vercel Hobby only allows daily crons; use an external scheduler (e.g. cron-job.org) that sends the header.
   - Or keep running `npm run keeper` on any always-on machine instead.

Token images and metadata go to Blob, so on-chain metadata URIs keep working independently of the site deploys.

## Mainnet checklist (not done, needs your input)

1. Your own platform wallet (hardware wallet or a dedicated hot wallet for the keeper) in `PLATFORM_KEYPAIR_PATH`.
   It needs SOL for transaction fees only; all flywheel money is $SHITCOIN.
2. A paid RPC in `NEXT_PUBLIC_RPC_URL`.
3. Done: images + metadata on Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set.
4. Real curve numbers (`CURVE_*`, in $SHITCOIN), then `npm run create-config -- --mainnet` (the flag is required on mainnet).
5. Meteora's own migration keeper only handles standard quote thresholds, so keep `FLYWHEEL_AUTO_MIGRATE=true`.
6. Optional: a SOL → $SHITCOIN zap (Jupiter) so buyers don't need to hold $SHITCOIN first.
7. Done: token list + burn history in Upstash Redis when its env vars are set.

## Safety notes

- The platform wallet must not hold launched memes or spare $SHITCOIN for anything else: the keeper burns its
  full balance of each meme after a buyback, and burns $SHITCOIN out of the fees it just claimed.
- Buybacks are capped per cycle (`FLYWHEEL_MAX_SPEND`, in $SHITCOIN) and slippage-limited (`FLYWHEEL_SLIPPAGE_BPS`).
- `FLYWHEEL_DRY_RUN=true` logs a cycle without sending anything.
- `npx tsx scripts/flywheel-once.ts <mint>` runs one cycle for one meme.
