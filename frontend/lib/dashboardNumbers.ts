// Keep small nonzero amounts visible without rounding the underlying measurements.
const regular = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const small = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 2 });

export function dashboardNumber(value: number | string) {
  const n = Number(value);
  return (Math.abs(n) < 0.01 ? small : regular).format(n);
}
