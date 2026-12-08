// Creates the platform's DBC config: every token launched on the platform uses it, paired against $SHITCOIN.
// The platform wallet is the fee claimer, the creator gets 0% of trading fees,
// and 100% of the post-migration LP goes to the platform, permanently locked,
// so every fee stream feeds the flywheel.
import "dotenv/config";
import fs from "node:fs";
import { Keypair } from "@solana/web3.js";
import { PublicKey } from "@solana/web3.js";
import {
  ActivationType,
  BaseFeeMode,
  CollectFeeMode,
  DynamicBondingCurveClient,
  MigrationFeeOption,
  MigrationOption,
  TokenAuthorityOption,
  TokenDecimal,
  TokenType,
  buildCurveWithMarketCap,
} from "@meteora-ag/dynamic-bonding-curve-sdk";
import { getConnection, loadPlatformKeypair } from "../src/lib/server/platform";
import { NETWORK, QUOTE_MINT } from "../src/lib/env";

async function main() {
  if (!QUOTE_MINT) throw new Error("NEXT_PUBLIC_QUOTE_MINT is empty. On devnet run `npm run devnet-shitcoin` first.");
  const conn = getConnection();
  const platform = loadPlatformKeypair();
  const client = new DynamicBondingCurveClient(conn, "confirmed");
  if (NETWORK === "mainnet") {
    const sol = (await conn.getBalance(platform.publicKey)) / 1e9;
    console.log(`MAINNET. Platform wallet ${platform.publicKey.toBase58()} holds ${sol} SOL. Quote mint ${QUOTE_MINT}.`);
    if (!process.argv.includes("--mainnet")) throw new Error("Refusing to spend real SOL. Re-run with `npm run create-config -- --mainnet` once the settings above are right.");
  }

  const params = buildCurveWithMarketCap({
    token: {
      tokenType: TokenType.SPLToken,
      tokenBaseDecimal: TokenDecimal.SIX,
      tokenQuoteDecimal: TokenDecimal.SIX,
      tokenAuthorityOption: TokenAuthorityOption.Immutable,
      totalTokenSupply: 1_000_000_000,
      leftover: 0,
    },
    fee: {
      // Anti-snipe: fee decays from 25% to 1% over the first 60 seconds
      baseFeeParams: {
        baseFeeMode: BaseFeeMode.FeeSchedulerExponential,
        feeSchedulerParam: { startingFeeBps: 2500, endingFeeBps: 100, numberOfPeriod: 30, totalDuration: 60 },
      },
      dynamicFeeEnabled: true,
      collectFeeMode: CollectFeeMode.QuoteToken, // fees in $SHITCOIN -> fuel for the flywheel
      creatorTradingFeePercentage: 0, // all partner-side fees go to the platform
      poolCreationFee: 0,
      enableFirstSwapWithMinFee: true, // the creator's bundled first buy skips the snipe fee
    },
    migration: {
      migrationOption: MigrationOption.MET_DAMM_V2,
      migrationFeeOption: MigrationFeeOption.FixedBps100, // 1% fee on the DAMM v2 pool
      migrationFee: { feePercentage: 0, creatorFeePercentage: 0 },
    },
    liquidityDistribution: {
      partnerPermanentLockedLiquidityPercentage: 100,
      partnerLiquidityPercentage: 0,
      creatorPermanentLockedLiquidityPercentage: 0,
      creatorLiquidityPercentage: 0,
    },
    lockedVesting: {
      totalLockedVestingAmount: 0,
      numberOfVestingPeriod: 0,
      cliffUnlockAmount: 0,
      totalVestingDuration: 0,
      cliffDurationFromMigrationTime: 0,
    },
    activationType: ActivationType.Timestamp,
    initialMarketCap: Number(process.env.CURVE_INITIAL_MARKET_CAP ?? 50_000),
    migrationMarketCap: Number(process.env.CURVE_MIGRATION_MARKET_CAP ?? 500_000),
  });

  const config = Keypair.generate();
  const tx = await client.partner.createConfig2({
    ...params,
    config: config.publicKey,
    feeClaimer: platform.publicKey,
    leftoverReceiver: platform.publicKey,
    quoteMint: new PublicKey(QUOTE_MINT),
    payer: platform.publicKey,
  });
  const { blockhash } = await conn.getLatestBlockhash();
  tx.feePayer = platform.publicKey;
  tx.recentBlockhash = blockhash;
  tx.sign(platform, config);
  const sig = await conn.sendRawTransaction(tx.serialize());
  await conn.confirmTransaction(sig, "confirmed");
  console.log(`Config created on ${NETWORK}: ${config.publicKey.toBase58()}\ntx: ${sig}`);
  console.log(`Migration threshold: ${Number(params.migrationQuoteThreshold.toString()) / 1e6} $SHITCOIN`);

  const envPath = ".env";
  if (fs.existsSync(envPath)) {
    const env = fs.readFileSync(envPath, "utf8").replace(/^NEXT_PUBLIC_PLATFORM_CONFIG=.*$/m, `NEXT_PUBLIC_PLATFORM_CONFIG=${config.publicKey.toBase58()}`);
    fs.writeFileSync(envPath, env);
    console.log("Wrote NEXT_PUBLIC_PLATFORM_CONFIG to .env");
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
