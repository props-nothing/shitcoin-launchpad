"use client";
import Link from "next/link";
import type { TokenView } from "./types";
import { fmt, raw } from "./format";

export function Avatar({ t, size = "" }: { t: Pick<TokenView, "image" | "symbol">; size?: "" | "lg" | "xl" }) {
  return t.image ? <img className={`avatar ${size}`} src={t.image} alt="" /> : <div className={`avatar ${size}`}>{t.symbol.slice(0, 2)}</div>;
}

export default function TokenCard({ t, i = 0 }: { t: TokenView; i?: number }) {
  const burnedPct = Number(t.initialSupply) ? (raw(t.burnedRaw, t.decimals) / raw(t.initialSupply, t.decimals)) * 100 : 0;
  return (
    <Link
      href={`/token/${t.mint}`}
      className="panel card fade-in"
      style={{ animationDelay: `${i * 40}ms` }}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
      }}
    >
      <div className="card-head">
        <Avatar t={t} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row between" style={{ flexWrap: "nowrap" }}>
            <div className="card-name">{t.name}</div>
            {t.migrated ? <span className="badge live">Graduated</span> : <span className="badge fire">Curve</span>}
          </div>
          <div className="card-sym">${t.symbol}</div>
        </div>
      </div>
      <div className="card-metrics">
        <div className="metric"><div className="k">Mcap · 💩</div><div className="v">{fmt(t.marketCapQuote)}</div></div>
        <div className="metric"><div className="k">Burned</div><div className="v hot">{burnedPct.toFixed(2)}%</div></div>
        <div className="metric"><div className="k">💩 burned</div><div className="v">{fmt(t.flywheel.shitcoinBurned)}</div></div>
      </div>
      <div className="bar"><div style={{ width: `${Math.max(2, t.progress * 100).toFixed(1)}%` }} /></div>
      <div className="progress-meta">
        <span>{t.migrated ? "Live on DAMM v2" : "Bonding curve"}</span>
        <span>{(t.progress * 100).toFixed(1)}%</span>
      </div>
    </Link>
  );
}
