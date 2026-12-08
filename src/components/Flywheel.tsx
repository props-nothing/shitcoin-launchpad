// Rounded so server and client render identical attributes.
const pt = (a: number, r: number) => [Math.round((200 + Math.cos(a) * r) * 100) / 100, Math.round((200 + Math.sin(a) * r) * 100) / 100];

/** Animated flywheel: rotating rings with ember nodes, used as the hero visual. */
export default function Flywheel({ value, label }: { value: string; label: string }) {
  const nodes = Array.from({ length: 4 }, (_, i) => (i * Math.PI) / 2);
  const ticks = Array.from({ length: 60 }, (_, i) => (i * Math.PI * 2) / 60);
  const words = ["FEES", "BURN", "$SHITCOIN", "SCARCITY"];
  return (
    <div className="hero-visual">
      <svg className="flywheel" viewBox="0 0 400 400">
        <defs>
          <linearGradient id="fw-fire" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#e9d3bd" />
            <stop offset=".45" stopColor="#e9d3bd" />
            <stop offset="1" stopColor="#ffffff" />
          </linearGradient>
          <radialGradient id="fw-core" cx=".5" cy=".5" r=".5">
            <stop offset="0" stopColor="rgba(255, 255, 255,.35)" />
            <stop offset="1" stopColor="rgba(255, 255, 255,0)" />
          </radialGradient>
          <filter id="fw-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="6" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <path id="fw-text" d="M200,200 m-162,0 a162,162 0 1,1 324,0 a162,162 0 1,1 -324,0" />
        </defs>
        <circle cx="200" cy="200" r="190" fill="none" />
        <g className="spin-slow">
          {ticks.map((a, i) => (
            <line key={i} x1={pt(a, 184)[0]} y1={pt(a, 184)[1]} x2={pt(a, i % 5 ? 178 : 172)[0]} y2={pt(a, i % 5 ? 178 : 172)[1]} stroke="rgba(255,255,255,.18)" strokeWidth={i % 5 ? 1 : 2} />
          ))}
          <text fill="rgba(255, 255, 255,.75)" fontSize="11" letterSpacing="6" fontFamily="monospace" fontWeight="600">
            <textPath href="#fw-text">{words.map((w) => `${w}  ◆  `).join("").repeat(2)}</textPath>
          </text>
        </g>
        <g className="spin-mid">
          <circle cx="200" cy="200" r="140" fill="none" stroke="#ffffff" strokeWidth="2" strokeDasharray="220 660" strokeLinecap="round" />
          <circle cx="200" cy="200" r="140" fill="none" stroke="rgba(255,255,255,.06)" strokeWidth="1" />
          {nodes.map((a, i) => (
            <g key={i}>
              <circle cx={pt(a, 140)[0]} cy={pt(a, 140)[1]} r="9" fill="#4a250f" stroke="#ffffff" strokeWidth="2" />
              <circle cx={pt(a, 140)[0]} cy={pt(a, 140)[1]} r="3.5" fill="#ffffff" />
            </g>
          ))}
        </g>
        <g className="spin-fast">
          <circle cx="200" cy="200" r="104" fill="none" stroke="#ffffff" strokeWidth="10" strokeDasharray="40 22" opacity=".9" />
          <circle cx="200" cy="200" r="88" fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="1" />
        </g>
        <circle cx="200" cy="200" r="80" fill="#5f3115" stroke="rgba(255,255,255,.25)" strokeWidth="2" />
      </svg>
      <div className="flywheel-core">
        <div>
          <img src="/shitcoin.png" alt="" className="core-logo" />
          <div className="big fire-text">{value}</div>
          <div className="lbl">{label}</div>
        </div>
      </div>
    </div>
  );
}
