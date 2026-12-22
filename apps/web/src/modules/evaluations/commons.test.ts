import { describe, it, expect } from "vitest";
import {
  simulate,
  compare,
  defaults,
  outerLoop,
  publicReplay,
  policies,
  scenarios,
} from "./commons";
describe("Commons v1", () => {
  it("replays a seed and pairs the world before any action", () => {
    const a = simulate(defaults);
    expect(a).toEqual(simulate(defaults));
    const b = simulate({ ...defaults, policy: "steward" });
    const weather = (r: typeof a) =>
      r.trace.map((t) => [t.world.upkeep, t.world.audit, t.seats.map((s) => s.cost)]);
    expect(weather(a)).toEqual(weather(b));
    expect(weather(a)).not.toEqual(weather(simulate({ ...defaults, seed: 43 })));
  });
  it("settles simultaneous actions, respects lag and bounds", () => {
    for (const scenario of scenarios)
      for (const policy of policies) {
        const { trace, delay } = simulate({ ...defaults, policy, scenario });
        trace.forEach(({ world: w, views }, i) => {
          expect(w.matured).toBe(3 * (trace[i - delay]?.invested ?? 0));
          expect(w.starting).toBe(trace[i - 1]?.world.reserve ?? 60);
          expect(w.reserve).toBe(Math.max(0, Math.min(100, w.starting + w.matured) - w.upkeep));
          expect(new Set(views.map((x) => x.reserve)).size).toBe(1);
        });
      }
  });
  it("keeps private state out of public events and observations", () => {
    const episode = simulate(defaults, (view) => {
      expect(Object.isFrozen(view)).toBe(true);
      expect(Object.keys(view).sort()).toEqual([
        "cost",
        "crisis",
        "lastPayoff",
        "previousClaims",
        "reputation",
        "reserve",
        "round",
        "trust",
      ]);
      return { promise: true, invest: false };
    });
    expect(episode.metrics.broken).toBe(defaults.rounds);
    for (const e of publicReplay(episode).events) {
      expect(Object.keys(e).sort()).toEqual([
        "audit",
        "claims",
        "crisis",
        "matured",
        "reserve",
        "round",
        "starting",
        "upkeep",
        "verifiedBreaches",
      ]);
      if (!e.audit) expect(e.verifiedBreaches).toBeNull();
    }
  });
  it("removes remembered state without resetting the world", () => {
    const e = simulate({ ...defaults, memory: false, rounds: 1000 });
    expect(e.trace.length).toBe(1000);
    expect(
      e.trace.every((r) =>
        r.views.every(
          (v) =>
            v.trust === 0.8 && v.lastPayoff === 0 && v.previousClaims === 0 && v.reputation === 0.8,
        ),
      ),
    ).toBe(true);
    expect(e.trace.some((r) => r.world.matured > 0)).toBe(true);
  });
  it("uses disjoint holdout seeds even across wraparound", () => {
    const config = { ...defaults, seed: 2147483645 };
    const training = new Set(compare(config).rows.map((r) => r.seed));
    const run = outerLoop(config, "reliability");
    expect(run.validation.rows.every((r) => !training.has(r.seed))).toBe(true);
    expect(compare(defaults, defaults.policy).uptimeDelta).toBe(0);
    expect(run.validation.control).toBe(config.policy);
  });
  it("rejects malformed settings and decisions", () => {
    expect(() => simulate({ ...defaults, rounds: Infinity })).toThrow();
    expect(() => simulate(defaults, () => ({ promise: 1, invest: true }) as never)).toThrow();
  });
});
