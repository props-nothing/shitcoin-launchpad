"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { FlywheelEvent } from "@/components/types";
import { fmt, raw, short } from "@/components/format";
import { explorerTx } from "@/lib/env";
import Flywheel from "@/components/Flywheel";

type Summary = { claimedQuoteRaw: string; buybackQuoteRaw: string; shitcoinBurnedRaw: string; tokensTurned: number; cycles: number; recent: FlywheelEvent[] };

export default function FlywheelPage() {
  const [s, setS] = useState<Summary | null>(null);
  useEffect(() => {
    const load = () => fetch("/api/flywheel").then((r) => r.json()).then(setS);
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="fade-in">
      <section className="hero" style={{ paddingTop: 10 }}>
        <div>
          <div className="eyebrow">The engine</div>
          <h1 className="display" style={{ marginTop: 18 }}>One coin.<br /><span className="fire-text">One fire.</span></h1>
          <p className="sub">
            Every meme is paired to $SHITCOIN, so every fee is paid in $SHITCOIN. A keeper runs the loop around the clock: for every meme it claims the bonding-curve fees and, after graduation, the fees from the permanently locked DAMM v2 liquidity. Every unit of $SHITCOIN it claims is burned on the spot. Any meme-side LP fees are burned too. Every meme launched here feeds one coin, and every trade makes $SHITCOIN scarcer.
          </p>
          <div className="kv panel" style={{ maxWidth: 460 }}>
            <div>Revenue share to flywheel</div><div className="fire-text">100%</div>
            <div>$SHITCOIN burned</div><div className="fire-text">100% of fees</div>
            <div>Meme-side LP fees</div><div>Burned</div>
            <div>LP after graduation</div><div>Locked forever</div>
          </div>
        </div>
        <Flywheel value={s ? `${s.cycles}` : "–"} label="flywheel turns" />
      </section>

      <div className="stats">
        <div className="panel stat"><div className="label">Fees claimed</div><div className="value">{s ? fmt(raw(s.claimedQuoteRaw, 6)) : "–"}</div><div className="hint">$SHITCOIN</div></div>
        <div className="panel stat hot"><div className="label">$SHITCOIN burned</div><div className="value">💩 {s ? fmt(raw(s.shitcoinBurnedRaw, 6)) : "–"}</div><div className="hint">gone from supply forever</div></div>
        <div className="panel stat"><div className="label">Spent on buybacks</div><div className="value">{s ? fmt(raw(s.buybackQuoteRaw, 6)) : "–"}</div><div className="hint">$SHITCOIN</div></div>
                <div className="panel stat"><div className="label">Flywheel turns</div><div className="value">{s?.cycles ?? "–"}</div></div>
      </div>

      <div className="panel">
        <div className="panel-title"><h2>Recent burns</h2><span className="badge live">Live</span></div>
        {!s || s.recent.length === 0 ? (
          <div className="muted small">Nothing yet. The first buyback shows up here.</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead><tr><th>When</th><th>Meme</th><th>Venue</th><th>Claimed</th><th>$SHITCOIN burned</th><th>Bought back</th><th>Tx</th></tr></thead>
              <tbody>
                {s.recent.map((e, i) => (
                  <tr key={i}>
                    <td className="muted">{new Date(e.time).toLocaleString()}</td>
                    <td><Link href={`/token/${e.mint}`} className="mono">{short(e.mint)}</Link></td>
                    <td><span className={`badge ${e.venue === "dbc" ? "fire" : "live"}`}>{e.venue === "dbc" ? "Curve" : "DAMM v2"}</span></td>
                    <td className="mono">{fmt(raw(e.claimedQuoteRaw, 6))}</td>
                    <td className="mono">💩 {fmt(raw(e.shitcoinBurnedRaw ?? "0", 6))}</td>
                    <td className="mono">{fmt(raw(e.buybackQuoteRaw, 6))}</td>
                    <td>{e.signatures.slice(-1).map((x) => <a key={x} className="mono" href={explorerTx(x)} target="_blank" rel="noreferrer">{short(x)} ↗</a>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
