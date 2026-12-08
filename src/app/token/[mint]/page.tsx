"use client";
import { use, useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletButton } from "@/components/WalletButton";
import { useSendTx } from "@/components/useSendTx";
import type { FlywheelEvent, TokenView } from "@/components/types";
import { fmt, raw, short } from "@/components/format";
import { Avatar } from "@/components/TokenCard";
import BurnRing from "@/components/BurnRing";
import Tamed from "@/components/Tamed";
import { useQuoteBalance } from "@/components/useQuoteBalance";
import { NETWORK, explorerAccount, explorerTx } from "@/lib/env";

export default function TokenPage({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = use(params);
  const [data, setData] = useState<{ token: TokenView; events: FlywheelEvent[] } | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    fetch(`/api/tokens/${mint}`)
      .then((r) => r.json())
      .then((d) => (d.error ? setError(d.error) : (setData(d), setError(""))))
      .catch((e) => setError(String(e)));
  }, [mint]);

  useEffect(() => {
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);

  if (!data) return <div className="empty">{error || "Loading the fire…"}</div>;
  const t = data.token;
  const burned = raw(t.burnedRaw, t.decimals);
  const initial = raw(t.initialSupply, t.decimals);
  const burnedPct = initial ? (burned / initial) * 100 : 0;

  return (
    <div className="fade-in">
      <div className="panel token-hero">
        <div className="row" style={{ gap: 22, flexWrap: "wrap", position: "relative", zIndex: 1 }}>
          <Avatar t={t} size="xl" />
          <div style={{ flex: 1, minWidth: 240 }}>
            <div className="row" style={{ marginBottom: 8 }}>
              {t.migrated ? <span className="badge live">Graduated · DAMM v2</span> : <span className="badge fire">Bonding curve</span>}
              <span className="badge">Paired to $SHITCOIN</span>
              {t.mintRevoked && t.freezeRevoked && <span className="badge live">💩 Tamed</span>}
            </div>
            <h1 style={{ fontSize: 42 }}>{t.name} <span className="muted mono" style={{ fontSize: 20, fontWeight: 500 }}>${t.symbol}</span></h1>
            <div className="row links" style={{ marginTop: 12 }}>
              <a href="#" onClick={(e) => { e.preventDefault(); navigator.clipboard.writeText(t.mint); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>
                {copied ? "Copied ✓" : `${short(t.mint)} ⧉`}
              </a>
              <a href={explorerAccount(t.mint)} target="_blank" rel="noreferrer">Explorer ↗</a>
              {t.website && <a href={t.website} target="_blank" rel="noreferrer">Website ↗</a>}
              {t.twitter && <a href={t.twitter} target="_blank" rel="noreferrer">X ↗</a>}
              {t.telegram && <a href={t.telegram} target="_blank" rel="noreferrer">Telegram ↗</a>}
            </div>
          </div>
          <BurnRing pct={burnedPct} />
        </div>
      </div>

      <div className="stats">
        <div className="panel stat"><div className="label">Price</div><div className="value">{fmt(t.priceQuote)} $SHITCOIN</div></div>
        <div className="panel stat"><div className="label">Market cap</div><div className="value">{fmt(t.marketCapQuote)} $SHITCOIN</div></div>
        <div className="panel stat hot"><div className="label">Burned forever</div><div className="value">🔥 {fmt(burned)}</div><div className="hint">{burnedPct.toFixed(3)}% of supply</div></div>
        <div className="panel stat"><div className="label">$SHITCOIN burned</div><div className="value">💩 {fmt(t.flywheel.shitcoinBurned)}</div><div className="hint">{fmt(t.flywheel.buybackQuote)} more spent on buybacks · {t.flywheel.cycles} turns</div></div>
      </div>

      <div className="two">
        <div className="stack">
          {!t.migrated && (
            <div className="panel">
              <div className="panel-title"><h2>Road to graduation</h2><span className="fire-text" style={{ fontWeight: 700, fontSize: 22 }}>{(t.progress * 100).toFixed(2)}%</span></div>
              <div className="bar lg"><div style={{ width: `${Math.max(1.5, t.progress * 100).toFixed(2)}%` }} /></div>
              <p className="muted small" style={{ marginBottom: 0, lineHeight: 1.5 }}>
                {fmt(t.quoteReserve)} of {fmt(t.migrationThreshold)} $SHITCOIN in the curve. At 100% the pool migrates to Meteora DAMM v2, the LP is locked forever, and its fees keep feeding the flywheel.
              </p>
            </div>
          )}
          <Tamed t={t} />
          {t.description && (
            <div className="panel"><h2>About</h2><p style={{ margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.6, color: "#d9d4e0" }}>{t.description}</p></div>
          )}
          <div className="panel">
            <div className="panel-title"><h2>Flywheel activity</h2><span className="badge fire">Buyback → burn</span></div>
            {data.events.length === 0 ? (
              <div className="muted small" style={{ lineHeight: 1.5 }}>Nothing burned yet. Once this meme has earned a little in fees, the keeper claims them and burns all of it as $SHITCOIN. It shows up here.</div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table>
                  <thead><tr><th>When</th><th>Fees claimed</th><th>$SHITCOIN burned</th><th>Bought back</th><th>Burned</th><th>Tx</th></tr></thead>
                  <tbody>
                    {data.events.map((e, i) => (
                      <tr key={i}>
                        <td className="muted">{new Date(e.time).toLocaleString()}</td>
                        <td className="mono">{fmt(raw(e.claimedQuoteRaw, 6))} $SHITCOIN</td>
                        <td className="mono">💩 {fmt(raw(e.shitcoinBurnedRaw ?? "0", 6))}</td>
                        <td className="mono">{fmt(raw(e.buybackQuoteRaw, 6))} $SHITCOIN</td>
                        <td className="mono" style={{ color: "var(--flame)" }}>🔥 {fmt(raw(e.burnedRaw, t.decimals))}</td>
                        <td>{e.signatures.slice(-1).map((s) => <a key={s} className="mono" href={explorerTx(s)} target="_blank" rel="noreferrer">{short(s)} ↗</a>)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
        <div className="sticky"><Trade token={t} onDone={load} /></div>
      </div>
    </div>
  );
}

function Trade({ token, onDone }: { token: TokenView; onDone: () => void }) {
  const { publicKey } = useWallet();
  const sendTx = useSendTx();
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [amount, setAmount] = useState("");
  const [slippage, setSlippage] = useState("1");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);
  const { bal, refresh, drip, dripping, dripMsg } = useQuoteBalance(token.mint);

  async function trade() {
    if (!publicKey) return;
    setBusy(true);
    setMsg(null);
    try {
      const built = await fetch("/api/swap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ user: publicKey.toBase58(), mint: token.mint, side, amount: Number(amount), slippageBps: Math.round(Number(slippage) * 100) }),
      }).then((r) => r.json());
      if (built.error) throw new Error(built.error);
      const sig = await sendTx(built);
      const outDec = side === "buy" ? token.decimals : 6;
      setMsg({ ok: true, text: `Done. Received about ${fmt(raw(built.expectedOut, outDec))} ${side === "buy" ? "$" + token.symbol : "$SHITCOIN"}.`, sig });
      setAmount("");
      onDone();
      setTimeout(refresh, 1500);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const est = Number(amount) > 0 && token.priceQuote > 0 ? (side === "buy" ? Number(amount) / token.priceQuote : Number(amount) * token.priceQuote) : 0;

  return (
    <div className="panel glow">
      <div className="seg">
        <button className={`buy ${side === "buy" ? "on" : ""}`} onClick={() => setSide("buy")}>Buy</button>
        <button className={`sell ${side === "sell" ? "on" : ""}`} onClick={() => setSide("sell")}>Sell</button>
      </div>
      <label className="field">You pay</label>
      <div className="input-big">
        <input type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.0" />
        <span className="unit">{side === "buy" ? "$SHITCOIN" : "$" + token.symbol}</span>
      </div>
      <div className="bal-row">
        <span>
          Balance:{" "}
          <button className="link" style={{ color: "inherit", fontWeight: 500 }} onClick={() => bal && setAmount(String(raw(side === "buy" ? bal.quote : bal.meme, side === "buy" ? 6 : token.decimals)))}>
            {bal ? fmt(raw(side === "buy" ? bal.quote : bal.meme, side === "buy" ? 6 : token.decimals)) : "–"} {side === "buy" ? "$SHITCOIN" : "$" + token.symbol}
          </button>
        </span>
        {NETWORK !== "mainnet" && publicKey && <button className="link" disabled={dripping} onClick={drip}>{dripping ? "Dripping…" : "Get test $SHITCOIN"}</button>}
      </div>
      {dripMsg && <div className="muted small" style={{ marginTop: 6 }}>{dripMsg}</div>}
      {side === "buy" && (
        <div className="row" style={{ marginTop: 10 }}>
          {["1000", "5000", "10000", "50000"].map((v) => <button key={v} className="chip" onClick={() => setAmount(v)}>{Number(v).toLocaleString()}</button>)}
        </div>
      )}
      <div className="kv" style={{ marginTop: 18 }}>
        <div>You get (est.)</div><div>{est ? `${fmt(est)} ${side === "buy" ? "$" + token.symbol : "$SHITCOIN"}` : "–"}</div>
        <div>Slippage</div>
        <div>
          <input type="number" min="0.1" max="50" step="0.1" value={slippage} onChange={(e) => setSlippage(e.target.value)} style={{ width: 70, padding: "4px 8px", textAlign: "right", fontSize: 12.5, fontFamily: "var(--font-mono)" }} /> %
        </div>
        <div>Venue</div><div>{token.migrated ? "Meteora DAMM v2" : "Meteora DBC"}</div>
        <div>Fee destination</div><div className="fire-text">Burn $SHITCOIN + buyback</div>
      </div>
      <div style={{ marginTop: 20 }}>
        {publicKey ? (
          <button className={`btn lg full ${side}`} disabled={busy || !(Number(amount) > 0)} onClick={trade}>
            {busy ? "Confirm in wallet…" : `${side === "buy" ? "Buy" : "Sell"} $${token.symbol}`}
          </button>
        ) : (
          <div style={{ display: "grid", placeItems: "center" }}><WalletButton /></div>
        )}
      </div>
      {msg && (
        <div className={`notice ${msg.ok ? "ok" : "err"}`}>
          {msg.text} {msg.sig && <a href={explorerTx(msg.sig)} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>View tx ↗</a>}
        </div>
      )}
    </div>
  );
}
