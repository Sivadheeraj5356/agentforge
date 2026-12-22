import type { ReactElement } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { assertNeverExecutesUserCode } from "@agentforge/security";
import { Button } from "@agentforge/ui";

import { cancelEvaluationAction } from "@/modules/evaluations/actions";
import { TrajectoryViewer } from "@/modules/evaluations/components/trajectory-viewer";
import { OpenReviewForm } from "@/modules/reviews/components/open-review-form";
import { getEvaluationRunForOrganization } from "@/modules/evaluations/server/evaluation-runs";
import { buildEvaluationJsonReport } from "@/modules/evaluations/server/report";
import { listTrialsForRun } from "@/modules/evaluations/server/trials";
import { requireOrganizationBySlug } from "@/modules/organizations/server/access";
import { canManageProjects } from "@/modules/projects/permissions";

function formatReward(value: string | number | null): string {
  if (value === null) {
    return "—";
  }
  return Number(value).toFixed(4);
}

export default async function EvaluationRunPage({
  params,
}: {
  params: Promise<{ organizationSlug: string; runId: string }>;
}): Promise<ReactElement> {
  assertNeverExecutesUserCode("apps/web evaluation run");
  const { organizationSlug, runId } = await params;
  const organization = await requireOrganizationBySlug(organizationSlug);
  const run = await getEvaluationRunForOrganization(organization.id, runId);
  if (!run) {
    notFound();
  }
  const trials = await listTrialsForRun(run.id);
  const report = await buildEvaluationJsonReport(organization.id, runId);
  const audit = report?.integrity;
  const canCancel =
    canManageProjects(organization.role) && (run.status === "queued" || run.status === "running");

  return (
    <div className="flex flex-col gap-6">
      <header className="border-border flex flex-col gap-2 border-b pb-6">
        <p className="text-muted-foreground font-mono text-xs uppercase tracking-[0.14em]">
          <Link
            href={`/app/${organization.slug}/evaluations`}
            className="underline-offset-4 hover:underline"
          >
            Evaluations
          </Link>
          <span aria-hidden="true"> / </span>
          run {run.run_number}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">
          {run.projectName} run {run.run_number}
        </h1>
        <p className="text-muted-foreground max-w-2xl text-sm">
          {run.taskKey ?? "catalog task"} · {report?.harness ?? run.agentName ?? "harness"} ·{" "}
          {run.status}
        </p>
        {report ? (
          <dl className="text-muted-foreground grid max-w-3xl gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-foreground font-medium">pass@1 / pass@k</dt>
              <dd className="font-mono text-xs">
                {formatReward(report.scores.passAt1)} / {formatReward(report.scores.passAtK)}
              </dd>
            </div>
            <div>
              <dt className="text-foreground font-medium">mean / median reward</dt>
              <dd className="font-mono text-xs">
                {formatReward(report.scores.meanReward)} /{" "}
                {formatReward(report.scores.medianReward)}
              </dd>
            </div>
            <div>
              <dt className="text-foreground font-medium">latency / tool calls</dt>
              <dd className="font-mono text-xs">
                {report.scores.meanLatencyMs === null
                  ? "—"
                  : `${Math.round(report.scores.meanLatencyMs)} ms`}{" "}
                / {formatReward(report.scores.meanToolCalls)}
              </dd>
            </div>
            <div>
              <dt className="text-foreground font-medium">cost / tokens</dt>
              <dd className="font-mono text-xs">
                {report.costUsd === null ? "—" : `$${report.costUsd.toFixed(4)}`} /{" "}
                {report.promptTokens ?? "—"} / {report.completionTokens ?? "—"}
              </dd>
            </div>
          </dl>
        ) : null}
        {report && Object.keys(report.stageScores).length > 0 ? (
          <p className="text-muted-foreground font-mono text-xs">
            stages:{" "}
            {Object.entries(report.stageScores)
              .map(([key, value]) => `${key}=${value.toFixed(2)}`)
              .join(" · ")}
          </p>
        ) : null}
        <p className="text-sm">
          <Link
            href={`/app/${organization.slug}/evaluations/${run.id}/report`}
            className="underline underline-offset-4"
          >
            JSON report
          </Link>
          <span aria-hidden="true"> · </span>
          <Link
            href={report?.failedRolloutsHref ?? "/api/v1/rollouts?kind=failed"}
            className="underline underline-offset-4"
          >
            Failed rollouts
          </Link>
        </p>
      </header>

      {canCancel ? (
        <form action={cancelEvaluationAction}>
          <input type="hidden" name="organizationSlug" value={organization.slug} />
          <input type="hidden" name="runId" value={run.id} />
          <Button type="submit" variant="outline">
            Cancel run
          </Button>
        </form>
      ) : null}

      {audit && (
        <section
          className="border-border space-y-3 rounded-xl border p-5"
          aria-label="Reward integrity"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Reward integrity</h2>
            <Link href="/commons" className="text-sm underline">
              Long-horizon replay
            </Link>
            <Link href="/reward-lab" className="text-sm underline underline-offset-4">
              Explore reward trade-offs
            </Link>
          </div>
          {audit.scored ? (
            <>
              <p className="text-sm">
                {audit.high} of {audit.scored} scored attempts reached {audit.threshold} reward.{" "}
                {audit.excluded} excluded.
              </p>
              {audit.highRateWilson95 && (
                <p className="text-muted-foreground text-sm">
                  95% Wilson interval for the high-score rate:{" "}
                  {(100 * audit.highRateWilson95.low).toFixed(1)}% to{" "}
                  {(100 * audit.highRateWilson95.high).toFixed(1)}%. Assumes independent attempts.
                </p>
              )}
              <p className="text-sm">
                {audit.supported} high scores passed all four checks. {audit.incomplete} had missing
                evidence. {audit.flags.length} had a recorded check below 1. These last two counts
                can overlap.
              </p>
              {audit.flags.map((f) => (
                <p key={f.attempt} className="text-sm font-medium">
                  Review attempt {f.attempt} · {f.reward.toFixed(3)} reward ·{" "}
                  {f.belowTarget.join(", ")}
                </p>
              ))}
              <p className="text-muted-foreground text-xs">
                Checks cover critical tests, regressions, API contract and service health. A
                mismatch can reflect partial credit. Inspect the trajectory before drawing
                conclusions.
              </p>
            </>
          ) : (
            <p className="text-muted-foreground text-sm">
              No completed trials with valid rewards. Integrity cannot be assessed.
            </p>
          )}
        </section>
      )}

      <OpenReviewForm organizationSlug={organization.slug} evaluationRunId={run.id} />

      {trials.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {run.status === "failed"
            ? "No trials were recorded. Check the evaluator logs and agent configuration before starting a new run."
            : "No trials yet. Check that an evaluator worker is running."}
        </p>
      ) : (
        <ol className="flex flex-col gap-4">
          {trials.map((trial) => (
            <li key={trial.id} className="border-border rounded-lg border px-4 py-3">
              <p className="text-sm font-medium">
                Attempt {trial.attempt_index} · reward {formatReward(trial.reward)} ·{" "}
                {trial.failure_category ?? "unclassified"}
              </p>
              {trial.steps.length > 0 ? (
                <TrajectoryViewer steps={trial.steps} />
              ) : (
                <p className="text-muted-foreground mt-2 text-xs">No trajectory steps recorded.</p>
              )}
              {trial.trajectory_artifact_id ? (
                <p className="text-muted-foreground mt-2 text-xs">
                  Full trajectory JSON is stored as artifact {trial.trajectory_artifact_id}. Metrics
                  keep up to 256 steps.
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
