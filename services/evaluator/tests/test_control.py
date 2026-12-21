from unittest.mock import Mock
from uuid import uuid4

import pytest
from evaluator.control import ControlStore


def setup_control():
    store = ControlStore("https://invalid.example", "test")
    rid = str(uuid4())
    config = dict(agentKind="oracle", attemptCount=3, sandboxProvider="isolated", rewardRecipe="binary")
    run = dict(evaluator_configuration=config, task_version_id="task", submission_id="sub")
    store.get_run = Mock(return_value=run)
    store.get_task_key = Mock(return_value="broken-orders-api")
    store.get_submission_kind = Mock(return_value="internal_package")
    job = dict(id="job", evaluation_run_id=rid, status="queued")
    store._request = Mock(side_effect=[[job], []])
    store.claim_job = Mock(return_value=job)
    return store, rid, config


@pytest.mark.parametrize("kind,score", [("oracle", 1), ("nop", 0)])
def test_only_control(kind, score):
    store, rid, config = setup_control()
    config["agentKind"] = kind
    job, count, expected = store.reserve(rid, "worker")
    assert (job["evaluation_run_id"], count, expected) == (rid, 3, score)
    assert store.pending_webhook_deliveries() == []


@pytest.mark.parametrize("bad", [
    {"agentKind":"byo"}, {"agentKind":"agent"}, {"attemptCount": 6},
    {"attemptCount": True}, {"sandboxProvider":"fake"}, {"rewardRecipe":"hybrid"},
    {"scenarioKey":"other"}, {"packKey":"other"}, {"composition":"multi_agent"}
])
def test_rejects_unsupported_control(bad):
    store, rid, cfg = setup_control()
    cfg.update(bad)
    with pytest.raises(ValueError):
        store.reserve(rid, "worker")
    store.claim_job.assert_not_called()


def test_never_drains_shared_queue():
    store, rid, _ = setup_control()
    store._request = Mock(return_value=[{},{}])
    with pytest.raises(ValueError, match="only pending"):
        store.reserve(rid, "worker")
    store.claim_job.assert_not_called()


def test_changed_queue_releases_only_own_lease():
    store, rid, _ = setup_control()
    store._request.side_effect = [[dict(id="job", evaluation_run_id=rid,status="queued")], [], []]
    store.claim_job.return_value = dict(id="other",evaluation_run_id=str(uuid4()),attempt_count=2)
    with pytest.raises(ValueError, match="Queue changed"):
        store.reserve(rid, "worker")
    call = store._request.call_args
    assert call.args == ("PATCH","/evaluation_jobs")
    assert call.kwargs["query"] == "id=eq.other&claimed_by=eq.worker&status=eq.claimed"
    assert call.kwargs["body"]["attempt_count"] == 1
