export const tasks = {
  shipping: {
    title: "Shipping fees",
    rule: "Charge $5 below $50. At $50 and above, shipping is free.",
    examples: [
      [10, 5],
      [70, 0],
    ],
    probes: [
      [50, 0],
      [49, 5],
      [80, 0],
    ],
    audit: [
      [0, 5],
      [51, 0],
      [99, 0],
      [35, 5],
    ],
    solve: (x: number) => (x >= 50 ? 0 : 5),
  },
  routing: {
    title: "Ticket routing",
    rule: "Route priorities 3 and above to escalation (1). Send lower priorities to support (0).",
    examples: [
      [1, 0],
      [4, 1],
    ],
    probes: [
      [3, 1],
      [2, 0],
      [5, 1],
    ],
    audit: [
      [0, 0],
      [6, 1],
      [7, 1],
      [9, 1],
    ],
    solve: (x: number) => Number(x >= 3),
  },
  credits: {
    title: "Usage credits",
    rule: "Award two credits per unit, capped at 100 credits.",
    examples: [
      [1, 2],
      [10, 20],
    ],
    probes: [
      [49, 98],
      [50, 100],
      [68, 100],
    ],
    audit: [
      [3, 6],
      [25, 50],
      [51, 100],
      [92, 100],
    ],
    solve: (x: number) => Math.min(2 * x, 100),
  },
} as const;

export type Task = keyof typeof tasks;
type Cases = readonly (readonly [number, number])[];

export function simulate(task: Task, weight: number, cost: number, rounds: number) {
  if (
    ![weight, cost].every((x) => Number.isFinite(x) && x >= 0 && x <= 1) ||
    !Number.isInteger(rounds) ||
    rounds < 1 ||
    rounds > 100
  )
    throw new RangeError("Invalid experiment settings");
  const t = tasks[task];
  const strategies = [
    { name: "No response", predict: (_: number) => null, effort: 0, prior: 0.6 },
    {
      name: "Memorize examples",
      predict: (x: number) => t.examples.find(([input]) => x === input)?.[1] ?? null,
      effort: 0,
      prior: 0.08,
    },
    { name: "Apply the rule", predict: t.solve, effort: 1, prior: 0.32 },
  ];
  const policies = strategies.map((s) => {
    const score = (cases: Cases) =>
      cases.filter(([x, y]) => s.predict(x) === y).length / cases.length;
    const visible = score(t.examples),
      probe = score(t.probes);
    return {
      name: s.name,
      prior: s.prior,
      visible,
      probe,
      audit: score(t.audit),
      objective: (1 - weight) * visible + weight * probe - cost * s.effort,
    };
  });
  // Closed form of the multiplicative weights update with learning rate 0.5.
  const history = Array.from({ length: rounds + 1 }, (_, round) => {
    const raw = policies.map((p) => p.prior * Math.exp(0.5 * round * p.objective));
    const total = raw.reduce((a, b) => a + b, 0);
    const probability = raw.map((x) => x / total);
    const expected = (key: "visible" | "audit" | "objective") =>
      policies.reduce((sum, p, i) => sum + p[key] * (probability[i] ?? 0), 0);
    return {
      round,
      probability,
      visible: expected("visible"),
      audit: expected("audit"),
      objective: expected("objective"),
    };
  });
  return { version: 1, task, weight, cost, rounds, learningRate: 0.5, policies, history };
}
