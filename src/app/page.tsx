"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { TokenView } from "@/components/types";
import { fmt, raw } from "@/components/format";
import Flywheel from "@/components/Flywheel";
import TokenCard from "@/components/TokenCard";
import ShitcoinStats from "@/components/ShitcoinStats";
import { QUOTE_MINT } from "@/lib/env";
import { short } from "@/components/format";

type Sort = "new" | "burn" | "mcap" | "grad";

export default function Home() {
  const [tokens, setTokens] = useState<TokenView[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("new");
  const [shitBurned, setShitBurned] = useState<number | null>(null);
  useEffect(() => {
    fetch("/api/shitcoin").then((r) => r.json()).then((d) => typeof d.burned === "number" && setShitBurned(d.burned)).catch(() => {});
  }, []);

  useEffect(() => {
    const load = () =>
      fetch("/api/tokens")
        .then((r) => r.json())
        .then((d) => (Array.isArray(d) ? (setTokens(d), setError("")) : setError(d.error)))
        .catch((e) => setError(String(e)));
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);

  const totals = useMemo(() => {
    const ts = tokens ?? [];
    return {
      buyback: ts.reduce((a, t) => a + t.flywheel.buybackQuote, 0),
      shitBurned: ts.reduce((a, t) => a + t.flywheel.shitcoinBurned, 0),
      burnedTokens: ts.reduce((a, t) => a + raw(t.burnedRaw, t.decimals), 0),
      graduated: ts.filter((t) => t.migrated).length,
    };
  }, [tokens]);

  const list = useMemo(() => {
    const ts = (tokens ?? []).filter((t) => !q || `${t.name} ${t.symbol} ${t.mint}`.toLowerCase().includes(q.toLowerCase()));
    const pct = (t: TokenView) => raw(t.burnedRaw, t.decimals) / Math.max(1, raw(t.initialSupply, t.decimals));
    const by: Record<Sort, (a: TokenView, b: TokenView) => number> = {
      new: (a, b) => b.createdAt.localeCompare(a.createdAt),
      burn: (a, b) => pct(b) - pct(a),
      mcap: (a, b) => b.marketCapQuote - a.marketCapQuote,
      grad: (a, b) => b.progress - a.progress,
    };
    return [...ts].sort(by[sort]);
  }, [tokens, q, sort]);

  return (
    <>
      <section className="hero">
        <div className="fade-in">
          <div className="eyebrow">The $SHITCOIN launchpad</div>
          <h1 className="display" style={{ marginTop: 18 }}>
            Tame the
            <br />
            <span className="fire-text">shitcoins.</span>
          </h1>
          <p className="sub">
            Every meme launched here is paired to $SHITCOIN, so every buy of every meme is a $SHITCOIN buy. Fixed supply, immutable metadata, anti-snipe fees and LP locked forever. Every fee burns $SHITCOIN. One coin that everything feeds, to bring the space back together.
          </p>
          <div className="hero-cta">
            <Link href="/create" className="btn lg">💩 Launch a Shitcoin</Link>
            <Link href="/flywheel" className="btn ghost lg">How the flywheel works</Link>
          </div>
          <div style={{ marginTop: 22 }}><span className="pair-pill">Base pair · $SHITCOIN <span className="mono">{QUOTE_MINT ? short(QUOTE_MINT) : "not set"}</span></span></div>
        </div>
        <Flywheel value={shitBurned === null ? "–" : fmt(shitBurned)} label="$SHITCOIN burned" />
      </section>

      <ShitcoinStats />

      <div className="stats">
        <div className="panel stat hot"><div className="label">Burned by launchpad</div><div className="value">💩 {fmt(totals.shitBurned)}</div><div className="hint">$SHITCOIN burned from meme fees</div></div>
        <div className="panel stat"><div className="label">Launches</div><div className="value">{tokens?.length ?? "–"}</div><div className="hint">every one paired to $SHITCOIN</div></div>
        <div className="panel stat"><div className="label">Memes burned</div><div className="value">🔥 {fmt(totals.burnedTokens)}</div><div className="hint">removed from supply forever</div></div>
                <div className="panel stat"><div className="label">Graduated</div><div className="value">{totals.graduated}</div><div className="hint">live on Meteora DAMM v2</div></div>
      </div>

      <div className="steps">
        {[
          ["01", "Launch", "Your meme goes live on a Meteora bonding curve paired to $SHITCOIN, fixed supply, anti-snipe fee on."],
          ["02", "Trade", "Buyers pay in $SHITCOIN. Every swap pays its fee in $SHITCOIN to the flywheel."],
          ["03", "Claim", "The keeper claims every meme's fees, on the curve and from the locked LP after graduation."],
          ["04", "Burn $SHITCOIN", "100% of claimed fees are burned as $SHITCOIN. Every meme shrinks the one coin."],
        ].map(([n, t, d]) => (
          <div className="step" key={n}><div className="n">{n}</div><div className="t">{t}</div><div className="d">{d}</div></div>
        ))}
      </div>

      <div className="section-head">
        <div>
          <div className="eyebrow">Explore</div>
          <h1 style={{ marginTop: 10, marginBottom: 0 }}>Explore Shitcoins</h1>
        </div>
        <div className="row">
          <div className="filters">
            {(["new", "burn", "mcap", "grad"] as Sort[]).map((s) => (
              <button key={s} className={sort === s ? "on" : ""} onClick={() => setSort(s)}>
                {{ new: "Newest", burn: "Most burned", mcap: "Market cap", grad: "Near graduation" }[s]}
              </button>
            ))}
          </div>
          <div className="search">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input placeholder="Search name, symbol, mint" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
      </div>

      {error && <div className="notice err">{error}</div>}
      {tokens === null && !error && <div className="empty">Loading the fire…</div>}
      {tokens && list.length === 0 && (
        <div className="panel empty">
          No Shitcoins deployed yet. <Link href="/create" className="fire-text" style={{ fontWeight: 700 }}>Launch the first one →</Link>
        </div>
      )}
      <div className="grid">{list.map((t, i) => <TokenCard key={t.mint} t={t} i={i} />)}</div>
    </>
  );
}
