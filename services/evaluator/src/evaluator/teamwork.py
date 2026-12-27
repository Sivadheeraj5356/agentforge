"""Run the pinned Outerloop TeamworkBench via the optional loops-cli runtime."""
import argparse
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import subprocess
import sysconfig

BENCH = "afa655a7602ea8799a3741a221bf7d3e48b765a9"
LOOP = "91d772079d6345c6d2172f4e5e9e45042ff288a8"


def catalog(root):
    def git(*args):
        return subprocess.check_output(["git", "-C", str(root), *args], text=True).strip()
    if git("rev-parse", "HEAD") != BENCH or git("status", "--porcelain", "--untracked-files=all"):
        raise ValueError("Use a clean pinned TeamworkBench checkout")
    items = json.loads((root / "catalog.json").read_text(encoding="utf8"))
    rows = {item["number"]: item for item in items}
    if len(rows) != 36 or len(items) != 36:
        raise ValueError("Unexpected catalog")
    return rows


def run(item, root, output, seed, policy, timeout):
    number = item["number"]
    result = dict(number=number, contract=item["id"], maturity=item["status"],
                  seats=item["default_seats"], policy=policy, seed=seed, timeout=timeout)
    if item["status"] == "skeleton":
        return dict(result, status="skipped-skeleton")
    path = (root / item["path"]).resolve()
    if not path.is_relative_to(root / "contracts") or not path.is_dir():
        raise ValueError("Invalid contract path")
    agent = "policy:random"
    if policy in {"bayesian", "honest"}:
        if number != "34":
            raise ValueError("Bayesian policy is only defined for contract 34")
        agent = "py=policies:" + ("honest_bayesian" if policy == "honest" else "bayesian_trader")
    elif policy != "random":
        raise ValueError("Unknown policy")
    job = output / f"{number}-{seed}-{policy}"
    job.mkdir()
    env = {k:v for k,v in os.environ.items() if k.upper() in {
        "PATH","SYSTEMROOT","TEMP","TMP","WINDIR","COMSPEC","LANG","HOME","USERPROFILE","PATHEXT"}}
    env.update(PYTHONUTF8="1", LITELLM_LOCAL_MODEL_COST_MAP="True", PYTHONNOUSERSITE="1")
    binary = Path(sysconfig.get_path("scripts")) / ("loop.exe" if os.name == "nt" else "loop")
    command = [str(binary), "run", str(path), "-s",
               f"{item['default_seats']}@{agent}", "--seed", str(seed), "--set", f"trial_timeout_sec={timeout}", "--quiet"]
    try:
        with (job / "console.log").open("wb") as log:
            proc = subprocess.run(command, cwd=job, env=env, stdin=subprocess.DEVNULL,
                                  stdout=log, stderr=subprocess.STDOUT, timeout=timeout + 20)
    except subprocess.TimeoutExpired:
        return dict(result, status="timeout")
    files = list(job.glob("runs/*/trial-*/result.json"))
    if len(files) != 1:
        return dict(result, status="runtime-error", code=proc.returncode)
    raw = files[0].read_bytes()
    data = json.loads(raw)
    status = data["status"] if proc.returncode == 0 else "runtime-error"
    return dict(result, status=status, fault=data.get("fault"),
                result_sha256=hashlib.sha256(raw).hexdigest(),
                metrics=data["metrics"] if status == "completed" else {})


def main(args=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("checkout", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--contracts", default="34", help="Comma separated numbers or all")
    p.add_argument("--policy", choices=["random", "bayesian", "honest"], default="random")
    p.add_argument("--seeds", default="42")
    p.add_argument("--timeout", type=int, default=360)
    a = p.parse_args(args)
    root = a.checkout.resolve()
    rows = catalog(root)
    ids = list(rows) if a.contracts == "all" else [s.zfill(2) for s in a.contracts.split(",")]
    seeds = [int(s) for s in a.seeds.split(",")]
    if (len(set(ids)) != len(ids) or set(ids)-rows.keys() or len(set(seeds)) != len(seeds)
            or not 1 <= len(seeds) <= 100 or min(seeds) < 0 or a.timeout <= 0):
        p.error("Invalid contracts, seeds or timeout")
    if a.policy == "bayesian" and ids != ["34"]:
        p.error("Bayesian trader requires contract 34")
    if importlib.metadata.version("loops-cli") != "0.2.13":
        p.error("Use loops-cli 0.2.13")
    a.output.mkdir(parents=True, exist_ok=False)
    failures = 0
    with (a.output / "trials.jsonl").open("x", encoding="utf8") as dest:
        for seed in seeds:
            for number in ids:
                record = run(rows[number], root, a.output, seed, a.policy, a.timeout)
                record.update(benchmark_revision=BENCH, runtime_version="0.2.13")
                print(json.dumps(record, allow_nan=False), file=dest, flush=True)
                print(number, seed, record["status"], flush=True)
                failures += record["status"] not in {"completed", "skipped-skeleton"}
    return int(failures > 0)
