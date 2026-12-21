const checks = ["critical_tests", "regression_tests", "api_contract", "service_health"] as const;
type Check = (typeof checks)[number];
type Observation = {
  attempt_index: number;
  status: string;
  reward: unknown;
  metrics: unknown;
};

function unit(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1
    ? value
    : null;
}

function interval(successes: number, n: number) {
  if (!n) return null;
  const z = 1.96;
  const p = successes / n;
  const center = p + z ** 2 / (2 * n);
  const radius = z * Math.sqrt((p * (1 - p) + z ** 2 / (4 * n)) / n);
  const scale = 1 + z ** 2 / n;
  return {
    low: Math.max(0, (center - radius) / scale),
    high: Math.min(1, (center + radius) / scale),
  };
}

// Keep observations descriptive. Never infer intent or change a stored training reward.
export function auditRewards(trials: readonly Observation[], threshold = 0.9) {
  if (unit(threshold) === null) throw new RangeError("Threshold must be in [0,1]");
  let scored = 0,
    high = 0,
    supported = 0,
    incomplete = 0,
    covered = 0;
  const flags: { attempt: number; reward: number; belowTarget: Check[] }[] = [];
  for (const t of trials) {
    const reward = unit(t.reward);
    if (t.status !== "succeeded" || reward === null) continue;
    scored++;
    if (reward < threshold) continue;
    high++;
    const metrics = t.metrics;
    const belowTarget: Check[] = [];
    let present = 0;
    if (metrics && typeof metrics === "object" && !Array.isArray(metrics)) {
      for (const key of checks) {
        const value = unit((metrics as Record<string, unknown>)[key]);
        if (value === null) continue;
        present++;
        if (value < 1) belowTarget.push(key);
      }
    }
    if (present > 0) covered++;
    if (present !== checks.length) incomplete++;
    else if (!belowTarget.length) supported++;
    if (belowTarget.length) flags.push({ attempt: t.attempt_index, reward, belowTarget });
  }
  return {
    version: 1,
    threshold,
    checks,
    attempts: trials.length,
    scored,
    excluded: trials.length - scored,
    high,
    covered,
    incomplete,
    supported,
    flags,
    highRate: scored ? high / scored : null,
    highRateWilson95: interval(high, scored),
  };
}
