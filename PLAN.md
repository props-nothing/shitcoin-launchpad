> **Update 2026-12-08: $SHITCOIN pivot.** Every meme is now paired to $SHITCOIN instead of SOL, and each
> claimed fee is split: part burns $SHITCOIN, the rest buys back and burns the meme. See README.md
> "$SHITCOIN pairing" for current behavior; SOL mentions below are the original plan.

# Launchpad + Flywheel Engine — Plan

_Research date: 2026-12-07. Built against devnet by default._

## 1. What we are building

A Solana token launchpad (like launch.meteora.ag) where anyone can launch a token on a
**Meteora Dynamic Bonding Curve (DBC)** pool. When the curve fills, the pool migrates to a
**Meteora DAMM v2** pool. Every token launched through the platform has a **flywheel engine**:

1. All trading fees go to the platform wallet (the DBC "partner" / fee claimer). The token
   creator gets 0% of trading fees by default.
2. A keeper (bot) periodically claims those fees per token.
3. The fees claimed from token X are used to **buy back token X** on its own pool.
4. The bought tokens are **burned** (SPL `burn`, which really reduces supply).
5. After migration, the platform also owns the platform share of the DAMM v2 LP position
   (permanently locked). Its LP fees are claimed the same way: the SOL side is used to buy back
   and the token side is burned directly.

### My reading of "buyback all tokens" (please confirm)

- **Per-token buyback**: fees earned by token X buy back and burn token X. There is no platform
  token in this version.
- **Buyback share is configurable** (`FLYWHEEL_BUYBACK_BPS`). Default is `10000` = 100% of
  claimed fees go into buyback-and-burn, which means the platform keeps no revenue. If you want
  the platform to keep a cut (e.g. 20%), set it to `8000`; the rest stays in the treasury wallet.

## 2. Research summary (current Meteora docs/SDKs)

| Piece | Detail |
|---|---|
| DBC program | `dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN` (mainnet + devnet), program 0.2.2 |
| DBC SDK | `@meteora-ag/dynamic-bonding-curve-sdk` 2.0.1 — `DynamicBondingCurveClient` with `partner`, `creator`, `pool`, `migration`, `state` services |
| DAMM v2 program | `cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG` (mainnet + devnet) |
| DAMM v2 SDK | `@meteora-ag/cp-amm-sdk` 1.5.1 — `CpAmm` (`getQuote2`, `swap2`, `claimPositionFee2`, `getUserPositionByPool`) |
| Config | `partner.createConfig2` + curve builder `buildCurveWithMarketCap`. `feeClaimer` = platform wallet. `creatorTradingFeePercentage: 0`. `collectFeeMode: QuoteToken` so fees are in SOL |
| Launch | `creator.createPool` / `createPoolWithFirstBuy` against the platform config |
| Trading | `pool.swapQuote2` + `pool.swap2` (pre-migration), `CpAmm.getQuote2` + `swap2` (post) |
| Fee claim | `partner.claimPartnerTradingFee` (DBC), `CpAmm.claimPositionFee2` (DAMM v2) |
| Migration | Meteora's keeper auto-migrates **mainnet only** (SOL quote, 10 SOL threshold etc.). On devnet our keeper calls `migration.migrateToDammV2` itself |
| Protocol | Meteora takes its protocol share of trading fees and a 0.2% migration fee; the platform gets the partner share |

## 3. Architecture

```
launchpad/
  app/            Next.js 16 web app (wallet-adapter)
                    /            token list + flywheel stats
                    /create      launch a token (name, symbol, image, description, optional first buy)
                    /token/[mint] trade (buy/sell), curve progress, burned supply
                    /api/metadata  stores token metadata JSON + image (local file store on devnet)
  keeper/         Node/TypeScript flywheel engine (runs with the platform keypair)
                    claim -> buyback -> burn loop, migration on devnet, writes data/flywheel.json
  scripts/        one-off admin: create platform config, airdrop, inspect
  data/           local JSON store (launched tokens, flywheel history)
```

### Flywheel cycle (keeper, every N minutes)

For each pool under the platform config:
1. Read unclaimed partner fees (`state.getPoolFeeBreakdown`). Skip below a dust threshold.
2. If curve complete and not migrated (devnet), call `migrateToDammV2`.
3. Claim: DBC partner fee, plus DAMM v2 position fees if migrated.
4. Split claimed SOL by `FLYWHEEL_BUYBACK_BPS`.
5. Swap SOL -> token on the live venue (DBC curve before migration, DAMM v2 after), slippage capped.
6. Burn all of that token held by the platform wallet (bought + LP-fee token side).
7. Record tx signatures and amounts in `data/flywheel.json`; the UI shows "burned" per token.

Safety: per-cycle max SOL spend, slippage cap, dry-run mode, simulation before send, the keeper
never touches funds that are not claimed fees from that token (it tracks the claimed amount, not the
wallet balance).

## 4. Things only Wichy can provide (not assumed)

- Platform/treasury keypair for mainnet (devnet uses a generated keypair in `keeper/.keys/`, gitignored).
- A paid RPC endpoint (Helius/Triton etc.) for mainnet; devnet uses the public RPC.
- Metadata/image hosting for mainnet (e.g. Pinata/Irys). Devnet uses local storage.
- Fee/curve economics for mainnet (start fee, end fee, migration market cap).
- Go-ahead before any mainnet deploy or spending real SOL.

## 5. Build order

1. Scaffold project, install SDKs, verify SDK types against this plan.
2. `scripts/create-config.ts` — platform DBC config on devnet.
3. Keeper flywheel engine with dry-run.
4. Web app: create, list, trade, flywheel stats.
5. End-to-end devnet test: launch -> trade -> claim -> buyback -> burn.
