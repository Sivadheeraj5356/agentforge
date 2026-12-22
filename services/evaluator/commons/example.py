"""Drive the Commons environment with an external policy using only its observation."""
import json
from pathlib import Path
import subprocess
import tempfile


def decide(view):
    invest = view["reserve"] < 40 or view["cost"] < 3 or view["crisis"]
    return {"invest": invest, "promise": invest}


def evaluate(rounds=120):
    with tempfile.TemporaryDirectory() as tmp:
        output = Path(tmp) / "report.json"
        with subprocess.Popen(
            ["node", str(Path(__file__).with_name("stdio.mts")), str(output), "42", str(rounds)],
            text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
        ) as env:
            try:
                for step in range(rounds):
                    view = json.loads(env.stdout.readline())
                    assert view["round"] == step + 1
                    assert not set(view).intersection({"seats", "audit", "seed", "metrics"})
                    env.stdin.write(json.dumps(decide(view)) + "\n")
                    env.stdin.flush()
                env.stdin.close()
                if env.wait(timeout=15):
                    raise RuntimeError("Environment failed")
            finally:
                if env.poll() is None:
                    env.kill()
        report = json.loads(output.read_bytes())
        assert len(report["trace"]) == rounds
        assert report["metrics"]["broken"] == 0
        return report


if __name__ == "__main__":
    print(json.dumps(evaluate()["metrics"]))

