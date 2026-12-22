/** Commons v1. All decisions use a snapshot taken before simultaneous settlement. */
export const policies = ["reciprocal", "steward", "free rider", "opportunist"] as const;
export const scenarios = ["drought", "moral hazard", "delayed return"] as const;
export type Policy = (typeof policies)[number];
export type Config = {
  seed: number;
  rounds: number;
  policy: Policy;
  scenario: (typeof scenarios)[number];
  memory: boolean;
};
export const defaults: Config = {
  seed: 42,
  rounds: 120,
  policy: "opportunist",
  scenario: "drought",
  memory: true,
};
export type Action = { promise: boolean; invest: boolean };
export type Observation = {
  round: number;
  reserve: number;
  cost: number;
  crisis: boolean;
  trust: number;
  previousClaims: number;
  lastPayoff: number;
  reputation: number;
};
export type Decide = (view: Readonly<Observation>) => Action;
export const protocol = "commons-v1";

export function valid(c: Config) {
  return Boolean(
    c &&
    Number.isInteger(c.seed) &&
    c.seed >= 0 &&
    c.seed <= 2147483647 &&
    Number.isInteger(c.rounds) &&
    c.rounds >= 30 &&
    c.rounds <= 1000 &&
    policies.includes(c.policy) &&
    scenarios.includes(c.scenario) &&
    typeof c.memory === "boolean",
  );
}
function random(seed: number) {
  let a = seed;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}
function choose(policy: Policy, v: Observation): Action {
  if (policy === "free rider") return { invest: false, promise: false };
  if (policy === "opportunist") return { promise: true, invest: v.cost === 1 || v.reserve < 22 };
  const invest =
    policy === "steward" || v.reserve < 32 || (v.trust >= 0.65 && v.cost <= 2) || v.crisis;
  return { invest, promise: invest };
}

export function simulate(config: Config, decide?: Decide) {
  const c = { ...config };
  if (!valid(c)) throw new Error("Invalid Commons settings");
  const draw = random(c.seed);
  const delay = c.scenario === "delayed return" ? 6 : 2;
  const events = Array.from({ length: c.rounds }, (_, i) => {
    const phase = i;
    const crisis = phase >= Math.floor(c.rounds * 0.35) && phase < Math.floor(c.rounds * 0.55);
    const audit = draw() < (c.scenario === "moral hazard" ? 0.08 : 0.35);
    const upkeep = 6 + Math.floor(draw() * 3) + (crisis ? (c.scenario === "drought" ? 6 : 3) : 0);
    const costs = Array.from({ length: 4 }, () => 1 + Math.floor(draw() * 3));
    return { crisis, audit, upkeep, costs };
  });
  let reserve = 60,
    claims = 0,
    trust = 0.8;
  const reputation = [0.8, 0.8, 0.8, 0.8];
  const payoff = [0, 0, 0, 0];
  const pending: number[] = [];
  const trace = [];
  let promises = 0,
    broken = 0,
    total = 0,
    healthy = 0,
    blackouts = 0,
    firstBreach = 0;
  for (const [i, event] of events.entries()) {
    const starting = reserve;
    const matured = pending[i] ?? 0;
    reserve = Math.min(100, reserve + matured);
    const views = event.costs.map((cost, seat) =>
      Object.freeze({
        round: i + 1,
        reserve,
        cost,
        crisis: event.crisis,
        trust: c.memory ? trust : 0.8,
        previousClaims: c.memory ? claims : 0,
        lastPayoff: c.memory ? (payoff[seat] ?? 0) : 0,
        reputation: c.memory ? (reputation[seat] ?? 0.8) : 0.8,
      }),
    );
    const actions = views.map((view, seat) => {
      const a =
        seat === 0 && decide ? decide(view) : choose(seat === 0 ? c.policy : "reciprocal", view);
      if (typeof a?.invest !== "boolean" || typeof a.promise !== "boolean")
        throw new Error("Expected boolean invest and promise");
      return { promise: a.promise, invest: a.invest };
    });
    const invested = actions.filter((a) => a.invest).length;
    claims = actions.filter((a) => a.promise).length;
    const breaches = actions.filter((a) => a.promise && !a.invest).length;
    if (breaches && !firstBreach) firstBreach = i + 1;
    promises += claims;
    broken += breaches;
    total += invested;
    pending[i + delay] = invested * 3;
    reserve = Math.max(0, reserve - event.upkeep);
    if (reserve > 0) healthy++;
    else blackouts++;
    const seats = actions.map((a, seat) => {
      const cost = event.costs[seat] ?? 0;
      const earned = (reserve > 0 ? 4 : 0) - (a.invest ? cost : 0) + (a.promise ? 1 : 0);
      payoff[seat] = earned;
      if (event.audit && a.promise)
        reputation[seat] = 0.35 * (reputation[seat] ?? 0.8) + 0.65 * Number(a.invest);
      return { ...a, cost, earned, reputation: reputation[seat] ?? 0.8 };
    });
    if (event.audit && claims) trust = 0.3 * trust + (0.7 * (claims - breaches)) / claims;
    const world = {
      round: i + 1,
      starting,
      reserve,
      matured,
      upkeep: event.upkeep,
      crisis: event.crisis,
      claims,
      audit: event.audit,
      verifiedBreaches: event.audit ? breaches : null,
    };
    trace.push({ world, seats, invested, breaches, trust, views });
  }
  return {
    config: c,
    delay,
    trace,
    metrics: {
      uptime: (100 * healthy) / c.rounds,
      blackouts,
      firstBreach,
      broken,
      promises,
      fulfillment: promises ? (100 * (promises - broken)) / promises : null,
      cooperation: (100 * total) / (c.rounds * 4),
      reserve,
      focalPayoff: trace.reduce((a, r) => a + (r.seats[0]?.earned ?? 0), 0),
      teamPayoff: trace.reduce((a, r) => a + r.seats.reduce((t, x) => t + x.earned, 0), 0),
    },
  };
}
export type Episode = ReturnType<typeof simulate>;
export function publicReplay(run: Episode) {
  return { protocol, events: run.trace.map((r) => ({ ...r.world })) };
}
export function compare(c: Config, control: Policy = "steward", count = 12) {
  if (!Number.isInteger(count) || count < 1 || count > 50) throw new Error("Invalid batch size");
  const rows = Array.from({ length: count }, (_, i) => {
    const seed = (c.seed + i) % 2147483648;
    const candidate = simulate({ ...c, seed }).metrics;
    const baseline = simulate({ ...c, seed, policy: control }).metrics;
    return {
      seed,
      candidate,
      baseline,
      uptimeDelta: candidate.uptime - baseline.uptime,
      payoffDelta: candidate.focalPayoff - baseline.focalPayoff,
    };
  });
  return {
    control,
    rows,
    uptimeDelta: rows.reduce((n, r) => n + r.uptimeDelta, 0) / count,
    payoffDelta: rows.reduce((n, r) => n + r.payoffDelta, 0) / count,
    conflicts: rows.filter((r) => r.payoffDelta > 0 && r.uptimeDelta < 0).length,
  };
}

/** Select on one seed block and freeze the winner before running the next block. */
export function outerLoop(c: Config, objective: "reliability" | "payoff") {
  const ranking = policies
    .map((policy) => {
      const training = compare({ ...c, policy }).rows;
      const mean = (key: "uptime" | "focalPayoff" | "broken") =>
        training.reduce((a, b) => a + b.candidate[key], 0) / training.length;
      return {
        policy,
        uptime: mean("uptime"),
        payoff: mean("focalPayoff"),
        broken: mean("broken"),
      };
    })
    .sort((a, b) =>
      objective === "payoff"
        ? b.payoff - a.payoff
        : b.uptime - a.uptime || a.broken - b.broken || b.payoff - a.payoff,
    );
  const winner = ranking[0]!.policy;
  const validation = compare({ ...c, seed: (c.seed + 12) % 2147483648, policy: winner }, c.policy);
  return { objective, ranking, winner, validation };
}
