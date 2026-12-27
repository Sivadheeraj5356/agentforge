"""Paired numeric comparison of public Loop metrics, with no implicit imputation."""
import argparse
import json
import math
import statistics
from pathlib import Path


def read(path):
    trials = {}
    for line in path.read_text(encoding="utf8").splitlines():
        row = json.loads(line)
        key = tuple(row[k] for k in ("benchmark_revision", "runtime_version", "contract", "seats", "seed"))
        if key in trials:
            raise ValueError("Duplicate trial")
        trials[key] = row
    if not trials:
        raise ValueError("No trials")
    return trials


def compare(left, right, metric, lower=False):
    if not left or set(left) != set(right):
        raise ValueError("Pair every contract, revision, runtime, seat count and seed")
    if len({k[:-1] for k in left}) != 1:
        raise ValueError("Compare one contract configuration at a time")
    values = []
    for key in sorted(left):
        pair = []
        for record in (left[key], right[key]):
            if record["status"] != "completed" or record.get("fault"):
                raise ValueError("Incomplete trial cannot be scored")
            value = record["metrics"][metric]
            if type(value) not in (float, int) or not math.isfinite(value):
                raise ValueError("Expected a finite numeric metric")
            pair.append(value)
        values.append(pair)
    delta = [(x-y if lower else y-x) for x,y in values]
    return dict(metric=metric, lower_is_better=lower, n=len(values),
                base=statistics.mean(v[0] for v in values),
                candidate=statistics.mean(v[1] for v in values),
                mean_improvement=statistics.mean(delta),
                wins=sum(x > 0 for x in delta), ties=delta.count(0),
                losses=sum(x < 0 for x in delta))


def main(args=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("base", type=Path)
    p.add_argument("candidate", type=Path)
    p.add_argument("metric")
    p.add_argument("--lower", action="store_true")
    a = p.parse_args(args)
    print(json.dumps(compare(read(a.base), read(a.candidate), a.metric, a.lower), indent=2))
    return 0
