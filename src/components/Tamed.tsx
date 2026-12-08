import type { TokenView } from "./types";

/** The "tamed" safety checklist. Every line is either read on chain or fixed in the platform config every launch uses. */
export default function Tamed({ t }: { t: TokenView }) {
  const rows: [boolean, string, string][] = [
    [true, "Paired to $SHITCOIN", "Every buy is a $SHITCOIN buy. One shared base for the whole platform."],
    [t.mintRevoked, "Mint authority revoked", t.mintRevoked ? "Fixed supply, read on chain. Nobody can print more." : "Mint authority still set on chain."],
    [t.freezeRevoked, "Freeze authority revoked", t.freezeRevoked ? "Read on chain. Nobody can freeze your tokens." : "Freeze authority still set on chain."],
    [true, "Immutable metadata", "Name, ticker and image can't be swapped after launch."],
    [true, "Anti-snipe fee", "Starts at 25% and decays to 1% over the first 60 seconds."],
    [true, "Dev buy in the launch tx", "The creator's buy lands in the same transaction, so nobody gets in first."],
    [true, "LP locked forever", "On graduation 100% of the platform LP is permanently locked on DAMM v2. No rug."],
    [true, "Every fee burns", "Every fee this meme earns is claimed and burned as $SHITCOIN."],
  ];
  const ok = rows.filter((r) => r[0]).length;
  return (
    <div className="panel">
      <div className="panel-title"><h2>Tamed checklist</h2><span className={`badge ${ok === rows.length ? "live" : "fire"}`}>{ok}/{rows.length} tamed</span></div>
      <div className="tamed">
        {rows.map(([good, k, d]) => (
          <div key={k} className={`tamed-row ${good ? "ok" : "bad"}`}>
            <span className="tick">{good ? "✓" : "!"}</span>
            <div><div className="k">{k}</div><div className="d">{d}</div></div>
          </div>
        ))}
      </div>
    </div>
  );
}
