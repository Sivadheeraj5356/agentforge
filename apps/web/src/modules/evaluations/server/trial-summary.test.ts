import { describe, expect, it } from "vitest";
import { classifyFailure, gradedReward, modelComparisonFromRuns } from "./trial-summary";
import type { TrialView } from "./trials";
const run = {
  id: "a",
  run_number: 1,
  evaluator_configuration: { agentKind: "nop" },
  passAt1: 0,
  meanReward: 0,
  agentName: null,
};
const trial = {
  status: "succeeded",
  reward: 0,
  cost_usd: 0,
  prompt_tokens: 2,
  completion_tokens: 4,
  latency_ms: 20,
} as TrialView;
function row(...ts: TrialView[]) {
  return modelComparisonFromRuns([run], new Map([["a", ts]]))[0]!;
}
describe("Task comparison", () => {
  it("distinguishes a genuine zero from a missing grade", () => {
    expect(gradedReward(trial)).toBe(0);
    expect(classifyFailure(run, { ...trial, reward: null })).toContain("Ungraded");
    expect(classifyFailure(run, { ...trial, reward: 0.2 })).toContain("partial");
    expect(classifyFailure(run, { ...trial, reward: 1 })).toContain("check");
  });
  it("withholds aggregates after timeouts", () => {
    expect(row(trial, { ...trial, failure_category: "timeout", latency_ms: 100 })).toMatchObject({
      graded: 1,
      attempts: 2,
      timeouts: 1,
      meanLatencyMs: 20,
      meanReward: null,
      passAt1: null,
    });
  });
  it("totals complete measurements only", () => {
    expect(row(trial, { ...trial, cost_usd: 0.04 })).toMatchObject({ costUsd: 0.04, tokens: 12 });
    expect(row(trial, { ...trial, cost_usd: null, prompt_tokens: null })).toMatchObject({
      costUsd: null,
      tokens: null,
    });
  });
  it("does not invent samples from absent trials", () => {
    expect(row()).toMatchObject({ attempts: 0, meanLatencyMs: null, costUsd: null, tokens: null });
    for (const reward of [NaN, -1, Infinity, 2])
      expect(gradedReward({ ...trial, reward })).toBeNull();
  });
});
