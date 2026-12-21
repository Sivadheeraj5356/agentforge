"""Run reviewed Harbor suites on a dedicated worker. No uploads or hosted models."""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess

CATALOG = Path(__file__).resolve().parents[3] / "apps/web/public/open-suites.json"
SUITES = {row["id"]: row for row in json.loads(CATALOG.read_text(encoding="utf8"))}


def command(args):
    cmd = ["harbor", "run", "-e", "docker", "-n", "1", "-o", str(args.output.resolve())]
    if args.private:
        folder = args.private.resolve(strict=True)
        if not folder.is_dir() or not any(folder.rglob("task.toml")):
            raise ValueError("Expected a reviewed Harbor task directory")
        cmd += ["-p", str(folder)]
    else:
        suite = SUITES[args.suite]
        cmd += ["-d", suite["ref"]]
        if args.sample:
            if not suite["sample"]:
                raise ValueError("No sample selected")
            cmd += ["-i", "*/" + suite["sample"]]
    if args.limit:
        cmd += ["-l", str(args.limit)]
    if getattr(args, "shellcode", False):
        if not args.private:
            raise ValueError("Shellcode file mode requires a reviewed local task")
        cmd += ["-a", "file_agent:ShellcodeFileAgent"]
    elif args.model:
        if not re.fullmatch(r"[a-z0-9][a-z0-9._-]*:[a-z0-9][a-z0-9._-]*", args.model) or "cloud" in args.model:
            raise ValueError("Expected a local Ollama model:tag")
        cmd += ["-a", "terminus-2", "-m", "ollama_chat/" + args.model,
                "--ak", "api_base=http://127.0.0.1:11434"]
    else:
        cmd += ["-a", args.control]
    return cmd


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--private", type=Path)
    source.add_argument("--suite", choices=SUITES)
    agent = parser.add_mutually_exclusive_group(required=True)
    agent.add_argument("--control", choices=["oracle", "nop"])
    agent.add_argument("--model")
    agent.add_argument("--shellcode", action="store_true")
    parser.add_argument("--sample", action="store_true")
    parser.add_argument("--limit", type=int, default=1, help="0 runs the entire suite")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--plan", action="store_true")
    args = parser.parse_args()
    if args.limit < 0 or (args.private and args.sample):
        parser.error("Invalid task selection")
    cmd = command(args)
    if args.plan:
        print(json.dumps(cmd))
        return
    if args.private and any((p / ".git").exists() for p in [args.output.resolve(), *args.output.resolve().parents]):
        parser.error("Private logs must be outside a Git checkout")
    args.output.mkdir(mode=0o700, parents=True, exist_ok=False)
    env = {k: v for k, v in os.environ.items() if k in {
        "PATH", "HOME", "USERPROFILE", "SYSTEMROOT", "TEMP", "TMP", "LANG", "LOCALAPPDATA"
    }}
    env.update(LITELLM_LOCAL_MODEL_COST_MAP="True", DO_NOT_TRACK="1", OLLAMA_HOST="http://127.0.0.1:11434")
    if args.shellcode:
        env["PYTHONPATH"] = str(Path(__file__).resolve().parent)
    subprocess.run(cmd, check=True, env=env)
    trials = list(args.output.glob("*/*/result.json"))
    if not trials:
        raise RuntimeError("No completed trials")
    scores = []
    for path in trials:
        trial = json.loads(path.read_text(encoding="utf8"))
        rewards = (trial.get("verifier_result") or {}).get("rewards")
        if trial.get("exception_info") or not rewards:
            raise RuntimeError("Incomplete trial. Inspect local logs")
        scores.append(rewards)
    summary = dict(suite=args.suite or "private", agent="shellcode-file-7b" if args.shellcode else args.model or args.control,
                   sample=args.sample, limit=args.limit, trials=len(trials), rewards=scores)
    (args.output / "summary.json").write_text(json.dumps(summary, indent=2))
    print(json.dumps(summary))


if __name__ == "__main__":
    main()
