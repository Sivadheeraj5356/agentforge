"""One manual control run. Never drain unrelated work or dispatch pending webhooks."""
from __future__ import annotations

import os
from uuid import UUID
from typing import Any

from evaluator.config import load_config
from evaluator.store import EvaluatorStore
from evaluator.worker import process_job


class ControlStore(EvaluatorStore):
    def pending_webhook_deliveries(self) -> list[dict[str, Any]]:
        return []

    def reserve(self, run_id: str, worker: str) -> tuple[dict[str, Any], int, int]:
        rid = str(UUID(run_id))
        run = self.get_run(rid)
        cfg = run.get("evaluator_configuration") or {}
        kind = cfg.get("agentKind")
        count = cfg.get("attemptCount")
        if (
            kind not in ("oracle", "nop")
            or type(count) is not int or not 1 <= count <= 5
            or cfg.get("sandboxProvider") != "isolated"
            or cfg.get("rewardRecipe") != "binary"
            or cfg.get("composition", "single") != "single"
            or any(cfg.get(key) for key in ("packKey", "scenarioKey", "ablationId"))
            or run.get("suite_run_id")
            or self.get_task_key(run["task_version_id"]) != "broken-orders-api"
            or self.get_submission_kind(run["submission_id"]) != "internal_package"
        ):
            raise ValueError("Expected isolated binary Oracle or NOP on the built-in orders task")
        jobs = self._request(
            "GET", "/evaluation_jobs",
            query="status=in.(queued,claimed,running)&select=id,evaluation_run_id,status&limit=2",
        )
        if len(jobs) != 1 or jobs[0]["evaluation_run_id"] != rid or jobs[0]["status"] != "queued":
            raise ValueError("Control must be the only pending job")
        if self._request("GET", "/evaluation_trials", query=f"evaluation_run_id=eq.{rid}&select=id&limit=1"):
            raise ValueError("Control already has trials")
        job = self.claim_job(worker)
        if not job:
            raise ValueError("Job unavailable")
        if job["id"] != jobs[0]["id"] or job["evaluation_run_id"] != rid:
            # A concurrent cancellation or lease reclaim changed queue order.
            # Never execute that job. Release only our own unstarted lease.
            self._request("PATCH", "/evaluation_jobs",
                query=f"id=eq.{job['id']}&claimed_by=eq.{worker}&status=eq.claimed",
                body={"status":"queued", "claimed_by":None, "claimed_at":None,
                      "heartbeat_at":None, "attempt_count":job["attempt_count"]-1})
            raise ValueError("Queue changed during claim")
        return job, count, int(kind == "oracle")


def main() -> None:
    rid = str(UUID(os.environ["CONTROL_RUN_ID"]))
    config = load_config()
    store = ControlStore(config.supabase_url, config.service_role_key)
    job, count, expected = store.reserve(rid, config.worker_id)
    try:
        process_job(store, config, job)
    except Exception:
        store.mark_job(job["id"], "failed", last_error="Control evaluation failed")
        store.mark_run(rid, "failed", started=False, completed=True)
        raise
    rows = store._request("GET", "/evaluation_trials",
        query=f"evaluation_run_id=eq.{rid}&select=status,reward,attempt_index")
    if (store.get_run(rid)["status"] != "succeeded" or len(rows) != count
        or {r["attempt_index"] for r in rows} != set(range(1, count+1))
        or any(r["status"] != "succeeded" or r["reward"] != expected for r in rows)):
        raise ValueError("Persisted outcomes did not match the control")
    print(f"Verified {count} persisted trials with reward {expected}")


if __name__ == "__main__":
    try:
        main()
    except ValueError as error:
        # Only allow known operator guidance into public CI logs.
        if str(error).startswith(("Expected isolated", "Control must", "Control already",
                                  "Job unavailable", "Queue changed", "Persisted outcomes")):
            print(str(error))
        raise SystemExit(1) from None
    except Exception as error:
        print(f"Control stopped ({type(error).__name__})")
        raise SystemExit(1) from None
