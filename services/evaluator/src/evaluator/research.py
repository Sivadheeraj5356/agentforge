"""Replay trusted observations against a fixed, versioned workflow contract."""
import argparse
import hashlib
import json
from graphlib import TopologicalSorter
from pathlib import Path


def digest(obj):
    data = json.dumps(obj, sort_keys=True, allow_nan=False, separators=(",", ":"))
    return hashlib.sha256(data.encode()).hexdigest()


def handoffs(events):
    flags = [event["completed"] for event in events]
    if any(type(value) is not bool for value in flags):
        raise ValueError("completed must be a boolean")
    return dict(total=len(flags), completed=sum(flags),
                completion_rate=sum(flags) / len(flags) if flags else None)


def compile_trace(trace, budget):
    """Turn a reviewed demonstration into proposed checks, preserving evidence."""
    nodes = {}
    for event in trace:
        key = event["unit"]
        if key in nodes or not key or not event["evidence"] or "expected" not in event:
            raise ValueError("need a unique unit with evidence and an expected outcome")
        nodes[key] = {k: event[k] for k in ("evidence", "depends", "kind", "expected")}
    spec = dict(budget=budget, units=nodes)
    validate(spec)
    return spec


def validate(spec):
    units = spec["units"]
    if not units or type(spec["budget"]) is not int or spec["budget"] < 1:
        raise ValueError("invalid workflow or budget")
    for name, unit in units.items():
        if not name or not unit["evidence"] or not isinstance(unit["depends"], list):
            raise ValueError("missing evidence or invalid dependencies")
        if set(unit["depends"]) - units.keys():
            raise ValueError("unknown dependency")
        kind, expected = unit["kind"], unit["expected"]
        if kind not in ("exact", "contains", "fields"):
            raise ValueError("unknown check")
        if kind == "fields" and (not isinstance(expected, dict) or not expected):
            raise ValueError("empty field check")
        if kind == "contains" and (not isinstance(expected, str) or not expected.strip()):
            raise ValueError("empty text check")
    return tuple(TopologicalSorter({k: v["depends"] for k,v in units.items()}).static_order())


def matches(unit, value):
    target = unit["expected"]
    if unit["kind"] == "fields":
        return isinstance(value, dict) and all(
            k in value and digest(value[k]) == digest(v) for k, v in target.items())
    if unit["kind"] == "contains":
        return isinstance(value, str) and target in value
    return digest(target) == digest(value)


def replay(spec, steps):
    """One snapshot per round. Previously passed checks must be repeated."""
    order, units = validate(spec), spec["units"]
    done, seen, trace, work = set(), set(), [], []
    spent = 0
    for i, step in enumerate(steps):
        cost = step["cost"]
        if type(cost) is not int or cost <= 0:
            raise ValueError("cost must be a positive integer")
        if spent + cost > spec["budget"]:
            raise ValueError("workflow budget exceeded")
        spent += cost
        outputs = step["observations"]
        frontier = {k for k in order if set(units[k]["depends"]) <= done} - done
        if outputs.keys() - (frontier | seen):
            raise ValueError("premature or unknown observation")
        now = set()
        for key in order:
            node = units[key]
            if (key in outputs and set(node["depends"]) <= now
                    and matches(node, outputs[key])):
                now.add(key)
        action = step["action"]
        if action not in {"continue", "retry", "handoff", "stop"}:
            raise ValueError("unknown control action")
        if action == "stop" and i != len(steps)-1:
            raise ValueError("events after stop")
        if action == "handoff":
            if not step.get("to") or not step.get("agent") or step["to"] == step["agent"]:
                raise ValueError("handoff requires two distinct agents")
            work.append(dict(completed=i+1 < len(steps) and
                             steps[i+1].get("agent") == step["to"] and
                             bool(steps[i+1].get("ack")) and steps[i+1]["ack"] is True))
        trace.append(dict(round=i+1, action=action, ready=sorted(frontier), passed=sorted(now),
                          regressed=sorted(done-now), gained=sorted(now-done), spent=spent))
        done = now
        seen.update(now)
    return dict(trace=trace, passed=sorted(done), score=len(done)/len(units),
                regressions=sum(len(s["regressed"]) for s in trace), spent=spent,
                handoffs=handoffs(work), resolved=len(done)==len(units))


def compare(spec, runs):
    """Select on development evidence. A signed-off digest is required for release."""
    validate(spec)
    if not runs or runs[0].get("id") != "base" or len({r["id"] for r in runs}) != len(runs):
        raise ValueError("need a base and unique run ids")
    report = {}
    for run in runs:
        if run["contract"] != digest(spec):
            raise ValueError("contract changed")
        if not run.get("author") or not run.get("steps"):
            raise ValueError("empty trial")
        result = replay(spec, run["steps"])
        review = run.get("review", {})
        result["trial"] = digest({k:v for k,v in run.items() if k != "review"})
        result["reviewed"] = bool(review.get("by") and review["by"] != run["author"]
            and review.get("trial") == result["trial"] and review.get("approved") is True)
        report[run["id"]] = result
    base = report["base"]
    for key, result in report.items():
        result["delta"] = result["score"] - base["score"]
        result["lost"] = sorted(set(base["passed"]) - set(result["passed"]))
        result["eligible"] = (key != "base" and result["reviewed"] and not result["lost"]
            and result["delta"] > 0 and result["regressions"] <= base["regressions"]
            and result["handoffs"]["total"] == result["handoffs"]["completed"])
    eligible = [k for k,v in report.items() if v["eligible"]]
    selected = max(eligible, key=lambda k:(report[k]["score"], -report[k]["spent"]), default="base")
    return dict(contract=digest(spec), selected=selected, runs=report)


def main(args=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("operation", choices=["demo", "handoffs", "compile", "compare"])
    p.add_argument("input", type=Path, nargs="?")
    p.add_argument("--budget", type=int, default=32)
    opts = p.parse_args(args)
    if opts.operation == "demo":
        from evaluator.research_demo import demo
        print(json.dumps(demo(), indent=2))
        return 0
    if not opts.input:
        p.error("input is required")
    text = opts.input.read_text(encoding="utf-8-sig")
    if opts.operation == "compare":
        job = json.loads(text)
        result = compare(job["spec"], job["runs"])
    else:
        rows = [json.loads(line) for line in text.splitlines() if line.strip()]
        if opts.operation == "compile":
            spec = compile_trace(rows, opts.budget)
            result = dict(spec=spec, contract=digest(spec))
        else:
            result = handoffs(rows)
    print(json.dumps(result, indent=2))
    return 0
