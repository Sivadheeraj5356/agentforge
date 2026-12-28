import type { Json } from "@agentforge/contracts";
import type { EvaluationRunListItem } from "./evaluation-runs";
import type { TrialView, EvaluationTrial } from "./trials";
type ComparisonRun = Pick<
  EvaluationRunListItem,
  "id" | "run_number" | "evaluator_configuration" | "agentName" | "passAt1" | "meanReward"
>;
function agentKind(config: Json): string {
  if (typeof config !== "object" || config === null || Array.isArray(config)) {
    return "oracle";
  }
  const kind = (config as { agentKind?: unknown }).agentKind;
  return typeof kind === "string" ? kind : "oracle";
}

export function gradedReward(
  trial: Pick<EvaluationTrial, "failure_category" | "reward" | "status">,
): number | null {
  const value = trial.reward;
  return trial.status === "succeeded" &&
    trial.failure_category !== "timeout" &&
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1
    ? value
    : null;
}

export function classifyFailure(run: ComparisonRun, trial: TrialView | undefined): string {
  if (!trial) return "No trial recorded";
  if (trial.failure_category === "timeout") return "Timed out · score unavailable";
  const reward = gradedReward(trial);
  if (reward === null) return "Ungraded · " + trial.status;
  const kind = agentKind(run.evaluator_configuration);
  if (kind === "oracle")
    return reward === 1 ? "Oracle passed" : "Oracle failed · review the task and verifier";
  if (kind === "nop")
    return reward === 0
      ? "No-op rejected as expected"
      : reward === 1
        ? "No-op passed · check the verifier"
        : "No-op earned partial credit · review the rubric";
  return trial.failure_category && trial.failure_category !== "none"
    ? trial.failure_category
    : "Graded";
}

function total(
  trials: readonly TrialView[],
  field: "cost_usd" | "prompt_tokens" | "completion_tokens",
) {
  if (!trials.length) return null;
  let sum = 0;
  for (const t of trials) {
    const value = t[field];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
    sum += value;
  }
  return Number.isFinite(sum) ? sum : null;
}

export function modelComparisonFromRuns(
  runs: readonly ComparisonRun[],
  trialsByRunId: ReadonlyMap<string, readonly TrialView[]>,
) {
  return runs.flatMap((run) => {
    const trials = trialsByRunId.get(run.id) ?? [];
    if (!trials.length && run.passAt1 === null && run.meanReward === null) return [];
    const graded = trials.filter((t) => gradedReward(t) !== null);
    const latency = graded
      .map((t) => t.latency_ms)
      .filter((n): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0);
    const prompt = total(trials, "prompt_tokens"),
      completion = total(trials, "completion_tokens");
    const snapshots = new Set(trials.map((t) => t.model_snapshot ?? t.model_id).filter(Boolean));
    const complete = graded.length === trials.length;
    return [
      {
        runId: run.id,
        runNumber: run.run_number,
        modelSnapshot:
          snapshots.size > 1
            ? "Multiple snapshots"
            : ([...snapshots][0] ?? run.agentName ?? "harness"),
        agentName: run.agentName ?? agentKind(run.evaluator_configuration),
        passAt1: complete ? run.passAt1 : null,
        meanReward: complete ? run.meanReward : null,
        meanLatencyMs: latency.length ? latency.reduce((a, b) => a + b, 0) / latency.length : null,
        costUsd: total(trials, "cost_usd"),
        tokens: prompt === null || completion === null ? null : prompt + completion,
        graded: graded.length,
        attempts: trials.length,
        timeouts: trials.filter((t) => t.failure_category === "timeout").length,
      },
    ];
  });
}
