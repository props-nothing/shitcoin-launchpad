"use client";
import { useEffect, useState } from "react";
import { fmt, short } from "./format";

type S = {
  mint: string; supply: number; burned: number; burnedPct: number; burnedByFlywheel: number;
  priceUsd: number | null; marketCapUsd: number | null; change24h: number | null;
  volume24hUsd: number; liquidityUsd: number; txns24h: number; chartUrl: string;
};

const usd = (n: number | null, d = 0) => (n === null ? "–" : "$" + (n >= 1000 ? fmt(n) : n.toFixed(d)));

/** Live stats of the real $SHITCOIN (chain + DexScreener). */
export default function ShitcoinStats() {
  const [s, setS] = useState<S | null>(null);
  useEffect(() => {
    const load = () => fetch("/api/shitcoin").then((r) => r.json()).then((d) => !d.error && setS(d)).catch(() => {});
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, []);
  return (
    <section className="panel shit-stats">
      <div className="panel-title">
        <div className="row" style={{ gap: 12 }}>
          <img src="/shitcoin.png" alt="" width={34} height={34} style={{ borderRadius: 8 }} />
          <div>
            <h2 style={{ margin: 0 }}>$SHITCOIN live</h2>
            <div className="muted small mono">{s ? short(s.mint) : "loading…"}</div>
          </div>
        </div>
        {s && <a className="btn ghost" href={s.chartUrl} target="_blank" rel="noreferrer">Chart ↗</a>}
      </div>
      <div className="burn-meter">
        <div className="row between">
          <span className="k">Burned forever</span>
          <span className="v">{s ? `${s.burnedPct.toFixed(2)}%` : "–"}</span>
        </div>
        <div className="bar lg"><div style={{ width: `${s ? Math.max(0.5, Math.min(100, s.burnedPct)) : 0}%` }} /></div>
        <div className="row between muted small">
          <span>{s ? `${fmt(s.burned)} of 1B burned` : "–"}</span>
          <span>{s ? `${fmt(s.burnedByFlywheel)} by the launchpad flywheel` : ""}</span>
        </div>
      </div>
      <div className="shit-grid">
        <div><div className="k">Price</div><div className="v">{s?.priceUsd ? "$" + s.priceUsd.toPrecision(3) : "–"}</div></div>
        <div><div className="k">Market cap</div><div className="v">{usd(s?.marketCapUsd ?? null)}</div></div>
        <div><div className="k">24h</div><div className={`v ${s?.change24h != null ? (s.change24h >= 0 ? "up" : "down") : ""}`}>{s?.change24h != null ? `${s.change24h >= 0 ? "+" : ""}${s.change24h.toFixed(1)}%` : "–"}</div></div>
        <div><div className="k">Volume 24h</div><div className="v">{usd(s?.volume24hUsd ?? null)}</div></div>
        <div><div className="k">Liquidity</div><div className="v">{usd(s?.liquidityUsd ?? null)}</div></div>
        <div><div className="k">Supply</div><div className="v">{s ? fmt(s.supply) : "–"}</div></div>
      </div>
    </section>
  );
}
