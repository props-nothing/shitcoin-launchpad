"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletButton } from "@/components/WalletButton";
import { useSendTx } from "@/components/useSendTx";
import { Avatar } from "@/components/TokenCard";
import { useQuoteBalance } from "@/components/useQuoteBalance";
import { fmt, raw } from "@/components/format";
import { NETWORK } from "@/lib/env";

export default function Create() {
  const { publicKey } = useWallet();
  const sendTx = useSendTx();
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [desc, setDesc] = useState("");
  const [devBuy, setDevBuy] = useState("0");
  const { bal, drip, dripping, dripMsg } = useQuoteBalance();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!publicKey) return;
    setError("");
    const form = new FormData(e.currentTarget);
    try {
      setBusy("Uploading metadata…");
      const meta = await fetch("/api/metadata", { method: "POST", body: form }).then((r) => r.json());
      if (meta.error) throw new Error(meta.error);
      setBusy("Building launch transaction…");
      const built = await fetch("/api/launch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          creator: publicKey.toBase58(),
          name: meta.name, symbol: meta.symbol, description: meta.description, image: meta.image, uri: meta.uri,
          twitter: meta.twitter, telegram: meta.telegram, website: meta.website,
          firstBuy: Number(devBuy || 0),
        }),
      }).then((r) => r.json());
      if (built.error) throw new Error(built.error);
      setBusy("Approve in your wallet…");
      await sendTx(built);
      setBusy("Lit! Redirecting…");
      router.push(`/token/${built.mint}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy("");
    }
  }

  return (
    <>
      <div className="fade-in" style={{ marginBottom: 28 }}>
        <div className="eyebrow">New tamed meme</div>
        <h1 className="display" style={{ fontSize: "clamp(38px, 5vw, 60px)", marginTop: 14 }}>
          Launch a <span className="fire-text">tamed meme.</span>
        </h1>
        <p className="sub" style={{ marginTop: 14 }}>
          Your meme is paired to $SHITCOIN from block one. It starts on a Meteora bonding curve, graduates to DAMM v2 when it fills, and every fee it earns is burned as $SHITCOIN.
        </p>
      </div>

      <div className="two">
        <form className="panel" onSubmit={submit}>
          <div className="row" style={{ alignItems: "flex-start", gap: 20, flexWrap: "nowrap" }}>
            <label className="upload" title="Upload image">
              {preview ? <img src={preview} alt="" /> : <span>＋</span>}
              <input
                type="file" name="image" accept="image/png,image/jpeg,image/gif,image/webp" style={{ display: "none" }}
                onChange={(e) => { const f = e.target.files?.[0]; setPreview(f ? URL.createObjectURL(f) : ""); }}
              />
            </label>
            <div style={{ flex: 1 }}>
              <label className="field" style={{ marginTop: 0 }}>Name</label>
              <input name="name" required maxLength={32} placeholder="Flywheel Cat" value={name} onChange={(e) => setName(e.target.value)} />
              <label className="field">Ticker</label>
              <input name="symbol" required maxLength={10} placeholder="FCAT" value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} />
            </div>
          </div>
          <label className="field">Description</label>
          <textarea name="description" maxLength={1000} placeholder="Tell the world why this one burns brightest." value={desc} onChange={(e) => setDesc(e.target.value)} />
          <div className="row" style={{ gap: 10 }}>
            <div style={{ flex: 1, minWidth: 170 }}><label className="field">Website</label><input name="website" placeholder="https://" /></div>
            <div style={{ flex: 1, minWidth: 170 }}><label className="field">X / Twitter</label><input name="twitter" placeholder="https://x.com/…" /></div>
            <div style={{ flex: 1, minWidth: 170 }}><label className="field">Telegram</label><input name="telegram" placeholder="https://t.me/…" /></div>
          </div>
          <label className="field">Dev buy · bundled with launch, nobody can snipe ahead of you</label>
          <div className="input-big">
            <input type="number" min="0" step="any" value={devBuy} onChange={(e) => setDevBuy(e.target.value)} />
            <span className="unit">$SHITCOIN</span>
          </div>
          <div className="bal-row">
            <span>Balance: {bal ? fmt(raw(bal.quote, 6)) : "–"} $SHITCOIN</span>
            {NETWORK !== "mainnet" && publicKey && <button type="button" className="link" disabled={dripping} onClick={drip}>{dripping ? "Dripping…" : "Get test $SHITCOIN"}</button>}
          </div>
          {dripMsg && <div className="muted small" style={{ marginTop: 6 }}>{dripMsg}</div>}
          <div className="row" style={{ marginTop: 10 }}>
            {["0", "1000", "5000", "25000"].map((v) => <button type="button" key={v} className="chip" onClick={() => setDevBuy(v)}>{v === "0" ? "None" : `${Number(v).toLocaleString()}`}</button>)}
          </div>
          <div style={{ marginTop: 24 }}>
            {publicKey ? (
              <button className="btn lg full" disabled={!!busy}>{busy || "💩 Launch tamed meme"}</button>
            ) : (
              <div className="row between notice info" style={{ marginTop: 0 }}>
                <span>Connect a wallet to launch.</span>
                <WalletButton />
              </div>
            )}
          </div>
          {error && <div className="notice err">{error}</div>}
        </form>

        <div className="sticky" style={{ display: "grid", gap: 16 }}>
          <div className="panel glow">
            <div className="eyebrow" style={{ marginBottom: 14 }}>Live preview</div>
            <div className="row" style={{ gap: 14, flexWrap: "nowrap" }}>
              {preview ? <img className="avatar lg" src={preview} alt="" /> : <Avatar t={{ image: "", symbol: symbol || "??" }} size="lg" />}
              <div style={{ minWidth: 0 }}>
                <div className="card-name" style={{ fontSize: 22 }}>{name || "Your token"}</div>
                <div className="card-sym">${symbol || "TICKER"}</div>
              </div>
            </div>
            <p className="muted small" style={{ minHeight: 36, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{desc || "Your description shows up here."}</p>
            <div className="bar"><div style={{ width: "3%" }} /></div>
            <div className="progress-meta"><span>Bonding curve</span><span>0%</span></div>
          </div>
          <div className="panel">
            <h2>What you get</h2>
            <div className="kv">
              <div>Paired to</div><div className="fire-text">$SHITCOIN</div>
              <div>Supply</div><div>1,000,000,000 · fixed</div>
              <div>Metadata</div><div>Immutable</div>
              <div>Anti-snipe fee</div><div>25% → 1% in 60s</div>
              <div>Fees</div><div className="fire-text">100% burn $SHITCOIN</div>
              <div>After graduation</div><div>DAMM v2 · LP locked forever</div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
