"""Summarize paired first-attempt and repair outcomes without aggregating unrelated suites."""
from collections import Counter
import json
from pathlib import Path
import random
import sys


def paired(report):
    rows = report["results"]
    if report.get("mode") != "repair" or not rows or len({r["task"] for r in rows}) != len(rows):
        raise ValueError("Expected distinct paired repair tasks")
    diff = []
    transitions = Counter()
    for r in rows:
        a,b = r["first_passed"], r["passed"]
        if (r["oracle"] != 1 or r["nop"] != 0 or
            any(type(n) is not int or not 0 <= n <= 100 for n in (a,b)) or
            (r["byo"] == 1) != (b == 100) or (not r["accepted"] and a != b)):
            raise ValueError("Inconsistent controls or grading")
        diff.append(b-a)
        transitions["improved" if b>a else "regressed" if b<a else "unchanged"] += 1
    rng = random.Random(5356)
    n = len(rows)
    boot = sorted(sum(rng.choices(diff,k=n))/n for _ in range(10000))
    return dict(seed=report["seed"], tasks=n, checks=n*100,
                attempts=n+sum(r["retries"] for r in rows),
                accepted=sum(r["accepted"] for r in rows),
                initial=sum(r["first_passed"] for r in rows),
                final=sum(r["passed"] for r in rows),
                initially_solved=sum(r["first_passed"]==100 for r in rows),
                finally_solved=sum(r["passed"]==100 for r in rows),
                changes=dict(transitions), mean_change_pp=sum(diff)/n,
                exploratory_task_bootstrap_95_pp=[boot[249],boot[9749]])


if __name__ == "__main__":
    print(json.dumps(paired(json.loads(Path(sys.argv[1]).read_bytes())),indent=2))
