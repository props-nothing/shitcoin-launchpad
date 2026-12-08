// Background glow, grid and rising embers. Deterministic positions so server and client render the same.
export default function Ambient() {
  const embers = Array.from({ length: 22 }, (_, i) => {
    const r = (n: number) => ((Math.sin(i * 9301 + n * 49297) + 1) / 2);
    return {
      left: `${(r(1) * 100).toFixed(2)}%`,
      dur: `${(9 + r(2) * 14).toFixed(1)}s`,
      delay: `${(-r(3) * 20).toFixed(1)}s`,
      dx: `${((r(4) - 0.5) * 160).toFixed(0)}px`,
      size: `${(2 + r(5) * 3).toFixed(1)}px`,
    };
  });
  return (
    <div className="ambient" aria-hidden>
      <div className="embers">
        {embers.map((e, i) => (
          <span key={i} style={{ left: e.left, animationDuration: e.dur, animationDelay: e.delay, width: e.size, height: e.size, ["--dx" as string]: e.dx }} />
        ))}
      </div>
    </div>
  );
}
