"use client";
import { useEffect, useState } from "react";
import type { FlywheelEvent, TokenView } from "./types";
import { fmt, raw } from "./format";

/** Live marquee of recent buyback-and-burns. */
export default function Ticker() {
  const [items, setItems] = useState<string[]>([]);
  useEffect(() => {
    const load = async () => {
      try {
        const [fw, tokens] = await Promise.all([
          fetch("/api/flywheel").then((r) => r.json()),
          fetch("/api/tokens").then((r) => r.json()),
        ]);
        const bySym = new Map<string, TokenView>((Array.isArray(tokens) ? tokens : []).map((t: TokenView) => [t.mint, t]));
        const list = (fw.recent ?? []).slice(0, 12).map((e: FlywheelEvent) => {
          const t = bySym.get(e.mint);
          return `${t ? "$" + t.symbol : e.mint.slice(0, 4)}|${fmt(raw(e.shitcoinBurnedRaw ?? "0", 6))} $SHITCOIN|${fmt(raw(e.burnedRaw, t?.decimals ?? 6))}`;
        });
        setItems(list);
      } catch {}
    };
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, []);
  const rows = items.length ? items : ["TAME THE SHITCOINS||"];
  const loop = [...rows, ...rows, ...rows, ...rows];
  return (
    <div className="ticker">
      <div className="ticker-label">🔥 Live burns</div>
      <div style={{ overflow: "hidden", flex: 1 }}>
        <div className="ticker-track">
          {loop.map((s, i) => {
            const [a, b, c] = s.split("|");
            return (
              <span key={i}>
                {b ? <><b>{a}</b> burned 💩 {b} · burned 🔥 {c} ${a.replace("$", "")}</> : <><b>{a}</b> every meme paired to $SHITCOIN · every fee burns</>}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
