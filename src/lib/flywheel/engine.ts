/**
 * Flywheel engine ($SHITCOIN edition).
 *
 * Every token launched on the platform is paired against $SHITCOIN, so all fees arrive in $SHITCOIN.
 * For every pool under the platform DBC config:
 *   1. claim the platform (partner) trading fees from the bonding curve pool
 *   2. (devnet / optional) migrate a finished curve to DAMM v2
 *   3. claim LP fees from the platform's locked DAMM v2 position(s), if migrated
 *   4. of the claimed $SHITCOIN (times FLYWHEEL_BUYBACK_BPS):
 *        - FLYWHEEL_SHITCOIN_BURN_BPS is burned directly as $SHITCOIN
 *        - the rest buys back that pool's meme token on its own pool
 *   5. burn every unit of the meme the platform wallet holds
 *
 * The platform wallet must not hold launched meme tokens for any other purpose: step 5 burns its full
 * balance of each meme. $SHITCOIN is only ever burned up to the amount claimed in the same cycle.
 */
import { ComputeBudgetProgram, Connection, Keypair, PublicKey, Signer, Transaction } from "@solana/web3.js";
import { createBurnCheckedInstruction, getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";
import BN from "bn.js";
import {
  DAMM_V2_MIGRATION_FEE_ADDRESS,
  DynamicBondingCurveClient,
  SwapMode,
  U64_MAX,
  deriveDammV2PoolAddress,
  getCurrentPoint,
  getSwapQuoteTransferFees,
  getTokenProgram as getDbcTokenProgram,
  type PoolConfig,
  type VirtualPool,
} from "@meteora-ag/dynamic-bonding-curve-sdk";
import {
  CpAmm,
  SwapMode as DammSwapMode,
  getCurrentPoint as getDammCurrentPoint,
  getTokenProgram as getDammTokenProgram,
  getUnClaimLpFee,
} from "@meteora-ag/cp-amm-sdk";
import { appendFlywheelEvent, type FlywheelEvent } from "../server/store";
import { QUOTE_DECIMALS } from "../env";

export type FlywheelSettings = {
  /** Share of claimed fees that enter the flywheel at all (rest stays in the treasury). */
  buybackBps: number;
  /** Of the flywheel share: part burned directly as $SHITCOIN. The rest buys back the meme. */
  shitcoinBurnBps: number;
  minClaimRaw: bigint;
  maxSpendRaw: bigint;
  slippageBps: number;
  dryRun: boolean;
  autoMigrate: boolean;
};

const ui = (v: string | undefined, d: number) => BigInt(Math.floor(Number(v ?? d) * 10 ** QUOTE_DECIMALS));
const bps = (name: string, d: number) => {
  const n = Number(process.env[name] ?? d);
  if (!(n >= 0 && n <= 10000)) throw new Error(`${name} must be 0..10000`);
  return n;
};

export function settingsFromEnv(): FlywheelSettings {
  return {
    buybackBps: bps("FLYWHEEL_BUYBACK_BPS", 10000),
    shitcoinBurnBps: bps("FLYWHEEL_SHITCOIN_BURN_BPS", 10000),
    minClaimRaw: ui(process.env.FLYWHEEL_MIN_CLAIM, 100),
    maxSpendRaw: ui(process.env.FLYWHEEL_MAX_SPEND, 10_000_000),
    slippageBps: Number(process.env.FLYWHEEL_SLIPPAGE_BPS ?? 300),
    dryRun: (process.env.FLYWHEEL_DRY_RUN ?? "false") === "true",
    autoMigrate: (process.env.FLYWHEEL_AUTO_MIGRATE ?? "true") === "true",
  };
}

type Log = (msg: string) => void;

export class FlywheelEngine {
  readonly dbc: DynamicBondingCurveClient;
  readonly cpAmm: CpAmm;

  constructor(
    readonly connection: Connection,
    readonly platform: Keypair,
    readonly configAddress: PublicKey,
    readonly settings: FlywheelSettings,
    readonly log: Log = (m) => console.log(`[flywheel] ${m}`),
  ) {
    this.dbc = new DynamicBondingCurveClient(connection, "confirmed");
    this.cpAmm = new CpAmm(connection);
  }

  async send(tx: Transaction, extraSigners: Signer[] = []): Promise<string> {
    if (this.settings.dryRun) return "dry-run";
    tx.instructions.unshift(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 50_000 }));
    const { blockhash, lastValidBlockHeight } = await this.connection.getLatestBlockhash("confirmed");
    tx.feePayer = this.platform.publicKey;
    tx.recentBlockhash = blockhash;
    tx.sign(this.platform, ...extraSigners);
    const sig = await this.connection.sendRawTransaction(tx.serialize(), { skipPreflight: false, maxRetries: 3 });
    const res = await this.connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
    if (res.value.err) throw new Error(`tx ${sig} failed: ${JSON.stringify(res.value.err)}`);
    return sig;
  }

  async runCycle(): Promise<FlywheelEvent[]> {
    const config = await this.dbc.state.getPoolConfig(this.configAddress);
    if (!config) throw new Error(`Platform config ${this.configAddress.toBase58()} not found on chain`);
    if (!config.feeClaimer.equals(this.platform.publicKey)) {
      throw new Error(`Platform wallet ${this.platform.publicKey.toBase58()} is not the fee claimer of the config (${config.feeClaimer.toBase58()})`);
    }
    const pools = await this.dbc.state.getPoolsByConfig(this.configAddress);
    const s = this.settings;
    this.log(`cycle start: ${pools.length} pool(s), flywheel ${s.buybackBps / 100}% of fees (${s.shitcoinBurnBps / 100}% of that burns $SHITCOIN)${s.dryRun ? " [DRY RUN]" : ""}`);
    const events: FlywheelEvent[] = [];
    for (const p of pools) {
      try {
        const e = await this.processPool(p.publicKey, p.account, config);
        if (e) events.push(e);
      } catch (err) {
        this.log(`pool ${p.publicKey.toBase58()} (${p.account.poolState.baseMint.toBase58()}): ERROR ${(err as Error).message}`);
      }
    }
    this.log(`cycle done: ${events.length} token(s) turned the flywheel`);
    return events;
  }

  async processPool(poolAddress: PublicKey, pool: VirtualPool, config: PoolConfig): Promise<FlywheelEvent | null> {
    const me = this.platform.publicKey;
    const ps = pool.poolState;
    const mint = ps.baseMint;
    const quoteMint = config.quoteMint;
    const quoteProgram = getDbcTokenProgram(config.quoteTokenFlag);
    const baseProgram = getDbcTokenProgram(config.tokenType);
    const tag = mint.toBase58().slice(0, 6);
    const sigs: string[] = [];
    let claimedQuote = 0n;
    let claimedBase = 0n;

    // 1. DBC partner fees
    const breakdown = await this.dbc.state.getPoolFeeBreakdown(poolAddress);
    const uq = BigInt(breakdown.partner.unclaimedQuoteFee.toString());
    const ub = BigInt(breakdown.partner.unclaimedBaseFee.toString());
    if (uq >= this.settings.minClaimRaw || (ub > 0n && uq > 0n)) {
      const tx = await this.dbc.partner.claimPartnerTradingFee({
        feeClaimer: me,
        payer: me,
        pool: poolAddress,
        maxBaseAmount: U64_MAX,
        maxQuoteAmount: U64_MAX,
        receiver: me,
      });
      sigs.push(await this.send(tx));
      claimedQuote += uq;
      claimedBase += ub;
      this.log(`${tag}: claimed curve fees ${fmtQuote(uq)} $SHITCOIN`);
    }

    // 2. Migrate a finished curve
    let migrated = ps.isMigrated === 1;
    if (!migrated && this.settings.autoMigrate && ps.quoteReserve.gte(config.migrationQuoteThreshold)) {
      this.log(`${tag}: curve complete, migrating to DAMM v2`);
      const { transaction, firstPositionNftKeypair, secondPositionNftKeypair } = await this.dbc.migration.migrateToDammV2({ payer: me, pool: poolAddress });
      sigs.push(await this.send(transaction, [firstPositionNftKeypair, secondPositionNftKeypair]));
      migrated = !this.settings.dryRun;
    }

    // 3. DAMM v2 LP fees
    let dammPool: PublicKey | null = null;
    if (migrated) {
      dammPool = deriveDammV2PoolAddress(DAMM_V2_MIGRATION_FEE_ADDRESS[config.migrationFeeOption], mint, quoteMint);
      const positions = await this.cpAmm.getUserPositionByPool(dammPool, me);
      if (positions.length) {
        const st = await this.cpAmm.fetchPoolState(dammPool);
        const quoteIsA = st.tokenAMint.equals(quoteMint);
        for (const pos of positions) {
          const fee = getUnClaimLpFee(st, pos.positionState);
          const q = BigInt((quoteIsA ? fee.feeTokenA : fee.feeTokenB).toString());
          const b = BigInt((quoteIsA ? fee.feeTokenB : fee.feeTokenA).toString());
          if (q < this.settings.minClaimRaw && b === 0n) continue;
          const tx = await this.cpAmm.claimPositionFee2({
            owner: me,
            receiver: me,
            feePayer: me,
            pool: dammPool,
            position: pos.position,
            positionNftAccount: pos.positionNftAccount,
            tokenAMint: st.tokenAMint,
            tokenBMint: st.tokenBMint,
            tokenAVault: st.tokenAVault,
            tokenBVault: st.tokenBVault,
            tokenAProgram: getDammTokenProgram(st.tokenAFlag),
            tokenBProgram: getDammTokenProgram(st.tokenBFlag),
          });
          sigs.push(await this.send(tx));
          claimedQuote += q;
          claimedBase += b;
          this.log(`${tag}: claimed DAMM v2 LP fees ${fmtQuote(q)} $SHITCOIN + ${b} raw meme`);
        }
      }
    }

    if (claimedQuote === 0n && claimedBase === 0n) return null;

    // 4. Split the flywheel share: burn $SHITCOIN directly, buy back the meme with the rest
    const quoteAta = getAssociatedTokenAddressSync(quoteMint, me, false, quoteProgram);
    const quoteHeld = this.settings.dryRun ? claimedQuote : await tokenBalance(this.connection, quoteAta, quoteProgram);
    let flywheel = (claimedQuote * BigInt(this.settings.buybackBps)) / 10000n;
    if (flywheel > quoteHeld) flywheel = quoteHeld; // never touch more than we actually hold
    let shitBurn = (flywheel * BigInt(this.settings.shitcoinBurnBps)) / 10000n;
    let buyback = flywheel - shitBurn;
    if (buyback > this.settings.maxSpendRaw) buyback = this.settings.maxSpendRaw;

    const memeAta = getAssociatedTokenAddressSync(mint, me, false, baseProgram);
    const before = await tokenBalance(this.connection, memeAta, baseProgram);
    const venue: FlywheelEvent["venue"] = migrated ? "damm-v2" : "dbc";

    if (buyback > 1000n) {
      if (migrated && dammPool) {
        const st = await this.cpAmm.fetchPoolState(dammPool);
        const currentPoint = await getDammCurrentPoint(this.connection, st.activationType);
        const quote = this.cpAmm.getQuote2({
          inputTokenMint: quoteMint,
          slippage: this.settings.slippageBps / 100,
          currentPoint,
          poolState: st,
          tokenADecimal: st.tokenAMint.equals(quoteMint) ? QUOTE_DECIMALS : config.tokenDecimal,
          tokenBDecimal: st.tokenBMint.equals(quoteMint) ? QUOTE_DECIMALS : config.tokenDecimal,
          hasReferral: false,
          swapMode: DammSwapMode.ExactIn,
          amountIn: new BN(buyback.toString()),
        });
        const tx = await this.cpAmm.swap2({
          payer: me,
          pool: dammPool,
          inputTokenMint: quoteMint,
          outputTokenMint: mint,
          tokenAMint: st.tokenAMint,
          tokenBMint: st.tokenBMint,
          tokenAVault: st.tokenAVault,
          tokenBVault: st.tokenBVault,
          tokenAProgram: getDammTokenProgram(st.tokenAFlag),
          tokenBProgram: getDammTokenProgram(st.tokenBFlag),
          referralTokenAccount: null,
          poolState: st,
          swapMode: DammSwapMode.ExactIn,
          amountIn: new BN(buyback.toString()),
          minimumAmountOut: quote.minimumAmountOut ?? new BN(0),
        });
        sigs.push(await this.send(tx));
      } else {
        const fresh = (await this.dbc.state.getPool(poolAddress)) ?? pool;
        const currentPoint = await getCurrentPoint(this.connection, config.activationType);
        const transferFees = await getSwapQuoteTransferFees(this.connection, config, { baseMint: mint });
        // PartialFill: if the buyback would overshoot the migration threshold only the part that fits is spent.
        const quote = this.dbc.pool.swapQuote2({
          virtualPool: fresh,
          config,
          swapBaseForQuote: false,
          swapMode: SwapMode.PartialFill,
          amountIn: new BN(buyback.toString()),
          slippageBps: this.settings.slippageBps,
          hasReferral: false,
          currentPoint,
          ...transferFees,
        });
        const tx = await this.dbc.pool.swap2({
          owner: me,
          payer: me,
          pool: poolAddress,
          swapBaseForQuote: false,
          referralTokenAccount: null,
          swapMode: SwapMode.PartialFill,
          amountIn: new BN(buyback.toString()),
          minimumAmountOut: quote.minimumAmountOut ?? new BN(0),
        });
        sigs.push(await this.send(tx));
      }
      this.log(`${tag}: bought back with ${fmtQuote(buyback)} $SHITCOIN on ${venue}`);
    } else {
      // too small to swap: burn it as $SHITCOIN instead
      shitBurn += buyback;
      buyback = 0n;
    }

    // 5. Burn: the meme (everything the platform holds of it) and the $SHITCOIN share
    const after = this.settings.dryRun ? before : await tokenBalance(this.connection, memeAta, baseProgram);
    const burnTx = new Transaction();
    if (after > 0n) burnTx.add(createBurnCheckedInstruction(memeAta, mint, me, after, config.tokenDecimal, [], baseProgram));
    if (shitBurn > 0n) burnTx.add(createBurnCheckedInstruction(quoteAta, quoteMint, me, shitBurn, QUOTE_DECIMALS, [], quoteProgram));
    if (burnTx.instructions.length) {
      sigs.push(await this.send(burnTx));
      this.log(`${tag}: burned ${after} raw meme + ${fmtQuote(shitBurn)} $SHITCOIN`);
    }

    const event: FlywheelEvent = {
      time: new Date().toISOString(),
      mint: mint.toBase58(),
      pool: (dammPool ?? poolAddress).toBase58(),
      venue,
      claimedQuoteRaw: claimedQuote.toString(),
      claimedBaseRaw: claimedBase.toString(),
      buybackQuoteRaw: buyback.toString(),
      shitcoinBurnedRaw: shitBurn.toString(),
      boughtRaw: (after > before ? after - before : 0n).toString(),
      burnedRaw: after.toString(),
      signatures: sigs,
      dryRun: this.settings.dryRun,
    };
    await appendFlywheelEvent(event);
    return event;
  }
}

async function tokenBalance(connection: Connection, ata: PublicKey, programId: PublicKey): Promise<bigint> {
  try {
    return (await getAccount(connection, ata, "confirmed", programId)).amount;
  } catch {
    return 0n;
  }
}

export function fmtQuote(raw: bigint) {
  return (Number(raw) / 10 ** QUOTE_DECIMALS).toLocaleString("en-US", { maximumFractionDigits: 2 });
}
