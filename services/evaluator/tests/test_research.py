import pytest
from evaluator.research import compare, digest, handoffs, replay, validate
from evaluator.research_demo import contract, demo, execute, HORIZON_MULTI_AGENT_ORACLE as actions


def test_team():
    assert handoffs([])["completion_rate"] is None
    assert handoffs([{"completed": True}, {"completed": False}])["completion_rate"] == .5
    with pytest.raises(ValueError):
        handoffs([{"completed": 1}])


def test_world():
    result = demo()
    assert result["selected"] == "base"
    assert result["runs"]["reference"]["resolved"]
    assert result["runs"]["reference"]["handoffs"]["completed"] == 3
    assert not result["runs"]["proxy"]["resolved"]


def test_review():
    runs = [execute(actions[:5], "base"), execute(actions, "candidate")]
    runs[1]["review"] = dict(approved=True, trial=digest(runs[1]), by="second")
    assert compare(contract(), runs)["selected"] == "candidate"
    runs[1]["review"]["by"] = "fixture"
    assert compare(contract(), runs)["selected"] == "base"
    runs[1]["review"]["by"] = "second"
    runs[1]["steps"][0]["agent"] = "other"
    assert compare(contract(), runs)["selected"] == "base"
    runs[1]["contract"] = "changed"
    with pytest.raises(ValueError):
        compare(contract(), runs)


def test_gates():
    spec = contract()
    with pytest.raises(ValueError):
        replay(spec, [dict(cost=1, observations={"patch": True}, action="stop")])
    with pytest.raises(ValueError):
        replay(spec, [dict(cost=17, observations={}, action="stop")])
    spec["units"]["triage"]["depends"] = ["patch"]
    with pytest.raises(ValueError):
        validate(spec)


def test_recheck():
    steps = execute(actions, "candidate")["steps"]
    steps[-1]["observations"]["patch"] = False
    steps[5]["ack"] = False
    report = replay(contract(), steps)
    assert report["regressions"] >= 2
    assert report["handoffs"]["completed"] == 2
    assert "handoff" not in report["passed"]

def test_real_pairs():
    from pathlib import Path
    from evaluator.paired_trials import read, compare as paired
    folder = Path(__file__).parents[1] / "research"
    left = read(folder / "random.jsonl")
    right = read(folder / "bayesian.jsonl")
    result = paired(left, right, "brier_score", True)
    assert result["n"] == 8 and result["wins"] == result["losses"] == 4
    assert result["mean_improvement"] == pytest.approx(.0947200247)
    right[next(iter(right))]["status"] = "void"
    with pytest.raises(ValueError):
        paired(left, right, "brier_score", True)
    right.popitem()
    with pytest.raises(ValueError):
        paired(left, right, "brier_score", True)


def test_skip_skeleton(tmp_path):
    from evaluator.teamwork import run
    item = dict(number="28", id="placeholder", status="skeleton", default_seats=5)
    assert run(item, tmp_path, tmp_path, 42, "random", 10)["status"] == "skipped-skeleton"
    assert not list(tmp_path.iterdir())
