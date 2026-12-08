export function fmt(n: number, digits = 2) {
  if (!isFinite(n)) return "-";
  if (n === 0) return "0";
  if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(digits) + "B";
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(digits) + "M";
  if (Math.abs(n) >= 1e3) return (n / 1e3).toFixed(digits) + "K";
  if (Math.abs(n) < 0.0001) return n.toExponential(2);
  if (Math.abs(n) < 1) return String(Number(n.toPrecision(3)));
  return n.toFixed(digits);
}
export function raw(amount: string, decimals: number) {
  return Number(BigInt(amount)) / 10 ** decimals;
}
export function short(addr: string) {
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}
