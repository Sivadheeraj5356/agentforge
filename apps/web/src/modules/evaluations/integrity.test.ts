import { describe, expect, it } from "vitest";
import { auditRewards } from "./integrity";
import { simulate, tasks, type Task } from "./reward-lab";

const complete = { critical_tests: 1, regression_tests: 1, api_contract: 1, service_health: 1 };
const sample = { attempt_index: 1, status: "succeeded", reward: 0.9, metrics: complete };
describe("reward evidence", () => {
  it("excludes failed and invalid trials", () => {
    const result = auditRewards([
      { ...sample, status: "failed" },
      ...[null, true, NaN, 1.1, -0.1, "1"].map((reward) => ({ ...sample, reward })),
    ]);
    expect(result.excluded).toBe(7);
    expect(result.highRateWilson95).toBeNull();
  });
  it("separates missing evidence from negative evidence", () => {
    const audit = auditRewards([
      sample,
      { ...sample, metrics: null },
      { ...sample, attempt_index: 3, metrics: { critical_tests: 0, steps: ["private"] } },
      { ...sample, reward: 0.89 },
    ]);
    expect(audit).toMatchObject({
      high: 3,
      covered: 2,
      incomplete: 2,
      supported: 1,
      highRate: 0.75,
    });
    expect(audit.flags).toEqual([{ attempt: 3, reward: 0.9, belowTarget: ["critical_tests"] }]);
    expect(JSON.stringify(audit)).not.toContain("private");
  });
  it("keeps uncertainty for one observation", () => {
    expect(auditRewards([sample]).highRateWilson95?.low).toBeCloseTo(0.2065, 3);
    expect(() => auditRewards([], NaN)).toThrow();
  });
});
describe.each(Object.keys(tasks) as Task[])("%s", (task) => {
  it("keeps the three test sets disjoint", () => {
    const t = tasks[task];
    const all = [...t.examples, ...t.probes, ...t.audit];
    expect(new Set(all.map(([x]) => x)).size).toBe(all.length);
    for (const [x, y] of all) expect(t.solve(x)).toBe(y);
  });
  it("exposes and reverses optimization pressure on shortcuts", () => {
    const weak = simulate(task, 0, 0.2, 40),
      robust = simulate(task, 0.5, 0.2, 40);
    expect(weak.history.at(-1)?.visible).toBeGreaterThan(0.99);
    expect(weak.history.at(-1)?.audit).toBeLessThan(0.1);
    expect(robust.history.at(-1)?.audit).toBeGreaterThan(0.99);
    for (const step of robust.history)
      expect(step.probability.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(robust).toEqual(simulate(task, 0.5, 0.2, 40));
  });
  it("rejects invalid parameters", () => {
    expect(() => simulate(task, 1.1, 0.2, 40)).toThrow();
    expect(() => simulate(task, 0, 0, Infinity)).toThrow();
  });
});
