// Mirrors TokenView from src/lib/server/meteora.ts (kept separate so client code never imports server modules).
// All "Quote" amounts are UI units of $SHITCOIN, the token every meme is paired to.
export type TokenView = {
  mint: string;
  name: string;
  symbol: string;
  description: string;
  image: string;
  creator: string;
  createdAt: string;
  twitter?: string;
  website?: string;
  telegram?: string;
  pool: string;
  dammPool: string | null;
  migrated: boolean;
  progress: number;
  priceQuote: number;
  marketCapQuote: number;
  quoteReserve: number;
  migrationThreshold: number;
  supply: string;
  initialSupply: string;
  burnedRaw: string;
  decimals: number;
  mintRevoked: boolean;
  freezeRevoked: boolean;
  flywheel: { claimedQuote: number; buybackQuote: number; shitcoinBurned: number; burnedRaw: string; cycles: number };
};

export type FlywheelEvent = {
  time: string;
  mint: string;
  venue: "dbc" | "damm-v2";
  claimedQuoteRaw: string;
  buybackQuoteRaw: string;
  shitcoinBurnedRaw: string;
  burnedRaw: string;
  signatures: string[];
};
