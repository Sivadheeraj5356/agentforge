import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAuthenticatedUser } from "@/modules/auth/server/require-authenticated-user";
import {
  getEvaluationRunForOrganization,
  type EvaluationRunListItem,
} from "@/modules/evaluations/server/evaluation-runs";
import { listTrialsForRun, type TrialView } from "@/modules/evaluations/server/trials";

export type TaskEvaluationBundle = {
  readonly runs: readonly EvaluationRunListItem[];
  readonly trialsByRunId: ReadonlyMap<string, readonly TrialView[]>;
};

export async function listEvaluationsForTaskKey(
  organizationId: string,
  projectId: string,
  taskKey: string,
): Promise<TaskEvaluationBundle> {
  await requireAuthenticatedUser();
  const supabase = await createSupabaseServerClient();
  const { data: tasks, error: taskError } = await supabase
    .from("tasks")
    .select("id")
    .eq("external_key", taskKey);
  if (taskError) {
    throw new Error("Unable to load catalog tasks.");
  }
  const taskIds = (tasks ?? []).map((row) => row.id);
  if (taskIds.length === 0) {
    return { runs: [], trialsByRunId: new Map() };
  }
  const { data: versions, error: versionError } = await supabase
    .from("task_versions")
    .select("id")
    .in("task_id", taskIds);
  if (versionError) {
    throw new Error("Unable to load task versions.");
  }
  const versionIds = (versions ?? []).map((row) => row.id);
  if (versionIds.length === 0) {
    return { runs: [], trialsByRunId: new Map() };
  }

  const { data: runRows, error: runError } = await supabase
    .from("evaluation_runs")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("project_id", projectId)
    .in("task_version_id", versionIds)
    .order("created_at", { ascending: false });
  if (runError) {
    throw new Error("Unable to load evaluation runs.");
  }

  const runs: EvaluationRunListItem[] = [];
  const trialsByRunId = new Map<string, readonly TrialView[]>();
  for (const row of runRows ?? []) {
    const run = await getEvaluationRunForOrganization(organizationId, row.id);
    if (!run) {
      continue;
    }
    runs.push(run);
    trialsByRunId.set(run.id, await listTrialsForRun(run.id));
  }
  return { runs, trialsByRunId };
}

export { classifyFailure, modelComparisonFromRuns } from "./trial-summary";
