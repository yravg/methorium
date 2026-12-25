// Shared, deterministic post-processing. Never use viewer frame spacing as the solver time step.
export type ForceSample = { t: number; fx: number; fy: number; pMax: number };
export type Level = "coarse" | "medium" | "fine";
export type PhysicsCase = "impact" | "offshore" | "joint";
export const levels: Level[] = ["coarse", "medium", "fine"];
export const cases: PhysicsCase[] = ["impact", "offshore", "joint"];
export function matchesRecipe(expected: unknown, actual: unknown): boolean {
  if (!expected || !actual || typeof expected !== "object" || typeof actual !== "object") return false;
  return (
    Object.keys(expected).length === Object.keys(actual).length &&
    Object.entries(expected).every(
      ([k, v]) =>
        Object.hasOwn(actual, k) &&
        JSON.stringify((actual as Record<string, unknown>)[k]) === JSON.stringify(v),
    )
  );
}
export function integrate(series: ForceSample[], component: "fx" | "fy") {
  let sum = 0;
  for (let i = 1; i < series.length; i++) {
    const a = series[i - 1]!,
      b = series[i]!;
    sum += ((b.t - a.t) * (a[component] + b[component])) / 2;
  }
  return sum;
}
export function checkSeries(series: ForceSample[]) {
  if (series.length < 2 || series.length > 500000) throw new Error("Missing or excessive solver history.");
  let peak = -Infinity,
    peakTime = 0,
    pressure = -Infinity,
    pressureTime = 0,
    last = -1;
  for (const { t, fx, fy, pMax } of series) {
    if (![t, fx, fy, pMax].every(Number.isFinite) || t <= last || t < 0)
      throw new Error("Invalid solver values or time order.");
    last = t;
    const force = Math.hypot(fx, fy);
    if (force > peak) {
      peak = force;
      peakTime = t;
    }
    if (pMax > pressure) {
      pressure = pMax;
      pressureTime = t;
    }
  }
  return { peak, peakTime, pressure, pressureTime };
}
export function compare(previous: number, current: number) {
  return current === 0 ? null : Math.abs((previous - current) / current) * 100;
}
// A monotone contraction is a diagnostic, not proof of asymptotic convergence.
export function reduction(values: number[]) {
  if (values.length !== 3) return null;
  const a = values[1]! - values[0]!,
    b = values[2]! - values[1]!;
  return a * b > 0 && Math.abs(b) < Math.abs(a);
}
