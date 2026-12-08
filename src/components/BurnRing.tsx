/** Circular gauge of the share of supply burned. */
export default function BurnRing({ pct }: { pct: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const shown = Math.max(0, Math.min(100, pct));
  return (
    <svg className="burn-ring" viewBox="0 0 130 130">
      <defs>
        <linearGradient id="br-fire" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e9d3bd" />
          <stop offset=".5" stopColor="#e9d3bd" />
          <stop offset="1" stopColor="#ffffff" />
        </linearGradient>
      </defs>
      <circle cx="65" cy="65" r={r} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="10" />
      <circle cx="65" cy="65" r={r} fill="none" stroke="#ffffff" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(shown / 100) * c} ${c}`} transform="rotate(-90 65 65)" style={{ filter: "drop-shadow(0 0 6px rgba(255, 255, 255,.7))", transition: "stroke-dasharray .8s" }} />
      <text x="65" y="63" textAnchor="middle" fill="#fbf6f0" fontSize="22" fontWeight="700">{shown < 10 ? shown.toFixed(2) : shown.toFixed(1)}%</text>
      <text x="65" y="82" textAnchor="middle" fill="rgba(255,255,255,.7)" fontSize="9" letterSpacing="2" fontFamily="monospace">BURNED</text>
    </svg>
  );
}
