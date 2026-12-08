// Values safe to use in the browser and on the server.
export const NETWORK = process.env.NEXT_PUBLIC_NETWORK ?? "devnet";
export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const PLATFORM_CONFIG = process.env.NEXT_PUBLIC_PLATFORM_CONFIG ?? "";

export function explorerTx(sig: string) {
  return `https://solscan.io/tx/${sig}${NETWORK === "mainnet" ? "" : `?cluster=${NETWORK}`}`;
}
export function explorerAccount(addr: string) {
  return `https://solscan.io/account/${addr}${NETWORK === "mainnet" ? "" : `?cluster=${NETWORK}`}`;
}

// ---- Quote token: every launch is paired against $SHITCOIN ----
export const MAINNET_SHITCOIN_MINT = "26fF1MMy3w1m2VniEcGDX1W9a2bUG412LsSWgERQpump";
export const QUOTE_MINT = process.env.NEXT_PUBLIC_QUOTE_MINT || (NETWORK === "mainnet" ? MAINNET_SHITCOIN_MINT : "");
export const QUOTE_SYMBOL = "SHITCOIN";
export const QUOTE_TICKER = "$SHITCOIN";
export const QUOTE_DECIMALS = 6;
