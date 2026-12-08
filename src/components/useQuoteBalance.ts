"use client";
import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";

/** Raw $SHITCOIN (and optionally meme) balance of the connected wallet, plus a devnet faucet drip. */
export function useQuoteBalance(mint?: string) {
  const { publicKey } = useWallet();
  const [bal, setBal] = useState<{ quote: string; meme: string } | null>(null);
  const [dripping, setDripping] = useState(false);
  const [dripMsg, setDripMsg] = useState("");
  const refresh = useCallback(() => {
    if (!publicKey) return setBal(null);
    fetch(`/api/balance?wallet=${publicKey.toBase58()}${mint ? `&mint=${mint}` : ""}`)
      .then((r) => r.json())
      .then((d) => !d.error && setBal(d))
      .catch(() => {});
  }, [publicKey, mint]);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 15000);
    return () => clearInterval(t);
  }, [refresh]);
  const drip = useCallback(async () => {
    if (!publicKey) return;
    setDripping(true);
    setDripMsg("");
    try {
      const r = await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: publicKey.toBase58() }) }).then((r) => r.json());
      if (r.error) throw new Error(r.error);
      setDripMsg("250,000 test $SHITCOIN on the way.");
      setTimeout(refresh, 1500);
    } catch (e) {
      setDripMsg((e as Error).message);
    } finally {
      setDripping(false);
    }
  }, [publicKey, refresh]);
  return { bal, refresh, drip, dripping, dripMsg };
}
