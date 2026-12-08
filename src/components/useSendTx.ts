"use client";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { Transaction } from "@solana/web3.js";
import { useCallback } from "react";

function fromBase64(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Signs a server-built transaction with the connected wallet and sends it. */
export function useSendTx() {
  const { connection } = useConnection();
  const { signTransaction } = useWallet();
  return useCallback(
    async (built: { tx: string; blockhash: string; lastValidBlockHeight: number }) => {
      if (!signTransaction) throw new Error("Connect a wallet that can sign transactions");
      const tx = Transaction.from(fromBase64(built.tx));
      const signed = await signTransaction(tx);
      const sig = await connection.sendRawTransaction(signed.serialize(), { maxRetries: 3 });
      const res = await connection.confirmTransaction({ signature: sig, blockhash: built.blockhash, lastValidBlockHeight: built.lastValidBlockHeight }, "confirmed");
      if (res.value.err) throw new Error(`Transaction failed: ${JSON.stringify(res.value.err)}`);
      return sig;
    },
    [connection, signTransaction],
  );
}
