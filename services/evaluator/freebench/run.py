"""Generate fresh instances and grade Shellcode edits via AgentForge IsolatedSandbox."""
import base64
import json
import os
from pathlib import Path
import random
import secrets
import subprocess
import tempfile
import time

from evaluator.sandbox.isolated import IsolatedSandbox

HERE = Path(__file__).resolve().parent
BASE = "def solve(x, y):\n    return None\n"


def instances(r):
    a, b, c = r.randint(3, 11), r.randint(12, 29), r.randint(32, 99)
    return [
        ("overage", f"Total fee: {b} plus {a} per unit of x above the included y units.",
         f"{b}+{a}*max(0,x-y)", lambda x,y: b if x <= y else b+a*(x-y)),
        ("packing", f"How many boxes of capacity {b} are needed to hold x plus y items? Round up.",
         f"(x+y+{b-1})//{b}", lambda x,y: (x+y)//b + int((x+y)%b != 0)),
        ("clamp", f"Subtract {a} times y from x, then clamp the result to the inclusive range 0 to {c}.",
         f"min({c},max(0,x-{a}*y))", lambda x,y: sorted([0,c,x-a*y])[1]),
        ("rebate", f"Return x times y less a flat discount of {b} if x is at least {a}. Otherwise return x times y. Never return below zero.",
         f"max(0,x*y-{b}) if x>={a} else x*y", lambda x,y: max(0,x*y-(b if x>=a else 0))),
        ("clock", f"Starting at minute x on a circular clock with {c} minutes, move backwards y minutes. Return a minute from 0 through {c-1}.",
         f"(x-y)%{c}", lambda x,y: divmod(x-y,c)[1]),
        ("tiers", f"Charge {a} each for the first {b} units of x and {a+2} each after that. Add a fixed delivery fee y once.",
         f"min(x,{b})*{a}+max(0,x-{b})*{a+2}+y", lambda x,y: y+sum(a if i<b else a+2 for i in range(x))),
        ("distance", f"Distance between x and y after a free allowance of {a}. Return zero inside the allowance.", f"max(0,abs(x-y)-{a})", lambda x,y:max(0,max(x,y)-min(x,y)-a)),
        ("bundle", f"Each complete group of {a} items from x earns {b} points. Add y bonus points.", f"x//{a}*{b}+y", lambda x,y:divmod(x,a)[0]*b+y),
        ("remainder", f"How many extra items make x+y divisible by {b}? Return the smallest nonnegative number.", f"(-(x+y))%{b}", lambda x,y:next(i for i in range(b) if (x+y+i)%b==0)),
        ("interleave", f"Pair each x item with one y item until one side runs out. Each pair earns {b}, each unpaired item earns {a}. Return total.", f"min(x,y)*{b}+abs(x-y)*{a}",lambda x,y:a*(x+y)+(b-2*a)*min(x,y)),
        ("offset", f"Return the smaller of x plus {b} and y plus {a}.", f"min(x+{b},y+{a})",lambda x,y:x+b if x+b<y+a else y+a),
        ("rent", f"Rent for x days costs {a} per day up to a total cap of {c}. Add y after applying the cap.", f"min({c},x*{a})+y",lambda x,y:y+(c if x*a>c else x*a)),
        ("stride", f"Count multiples of {a} strictly greater than the smaller input and at most the larger input.", f"abs(x//{a}-y//{a})",lambda x,y:sum(i%a==0 for i in range(min(x,y)+1,max(x,y)+1))),
        ("stock", f"Start with x items, receive {b}, sell up to y available items. Return leftover stock.", f"max(0,x+{b}-y)",lambda x,y:x+b-min(y,x+b)),
        ("parity", f"If x+y is odd return {a} times x, else return {b} times y.", f"{a}*x if (x+y)%2 else {b}*y",lambda x,y:b*y if x%2==y%2 else a*x),
        ("weighted", f"Return the weighted average of x with weight {a} and y with weight {b}, rounded down.", f"({a}*x+{b}*y)//{a+b}",lambda x,y:divmod(a*x+b*y,a+b)[0]),
    ]


def main():
    raw = os.environ.get("BENCHMARK_SEED", "")
    seed = int(raw) if raw else secrets.randbits(48)
    if not 0 <= seed < 2**48:
        raise ValueError("Expected an unsigned 48-bit seed")
    r = random.Random(seed)
    results = []
    agent = Path(os.environ["SHELLCODE_ENTRY"]).resolve()
    for name, task, solution, reference in instances(r):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            fixture = root/name
            for folder in ["environment", "tests", "solution"]:
                (fixture/folder).mkdir(parents=True)
            (fixture/"environment/solution.py").write_text(BASE)
            visible = root/"visible"
            visible.mkdir()
            (visible/"solution.py").write_text(BASE)
            mode = os.environ.get("PROMPT_MODE", "plain")
            if mode == "examples":
                # Outside the entire graded input domain, independent of the hidden RNG.
                task += " Examples: " + ", ".join(
                    f"solve({x},{y})={reference(x,y)}"
                    for x, y in [(212, 3), (4, 221), (231, 231), (207, 215)]
                )
            (visible/"instruction.txt").write_text(task+" Inputs x and y are nonnegative integers. Return an integer.")
            start = time.monotonic()
            reply = json.loads(subprocess.check_output(["bun",str(agent)],cwd=visible,timeout=195))
            if mode == "repair":
                from reward import score
                first = (visible/"solution.py").read_text()
                # Public probes use inputs outside the hidden range. Never reuse hidden cases.
                probes = [(x,y,reference(x,y)) for x,y in
                          [(201,0),(0,201),(201,201),(205,207),(208,205),(219,1),
                           (1,223),(17,207),(3,201),(10,202),(223,220),(40,240)]]
                failures = [(x,y,v) for x,y,v in probes if not score(first,[(x,y,v)])]
                reply["probe_passes"] = len(probes)-len(failures)
                reply["retries"] = 0
                reply["accepted"] = False
                if failures:
                    prompt = task + " Inputs are nonnegative integers. Your previous attempt was " + first
                    prompt += " Wrong outputs. Required: " + ", ".join(
                        f"solve({x},{y})={v}" for x,y,v in failures[:3])
                    prompt += ". Correct the general rule. Return only the Python integer expression."
                    (visible/"instruction.txt").write_text(prompt)
                    (visible/"solution.py").write_text(BASE)
                    retry = json.loads(subprocess.check_output(["bun",str(agent)],cwd=visible,timeout=195))
                    reply["retries"] = 1
                    reply["retry_usage"] = retry.get("usage")
                    new = (visible/"solution.py").read_text()
                    if score(new,probes) > reply["probe_passes"]:
                        reply["accepted"] = True
                    else:
                        (visible/"solution.py").write_text(first)
            elapsed = round(time.monotonic()-start,2)
            candidate = (visible/"solution.py").read_bytes()
            # Generate the hidden tests only after inference completes.
            pairs = [(0,0),(0,1),(1,0),(1,1),(200,0),(0,200)]
            pairs += [(x,1) for x in range(2,31)]
            pairs += [(r.randrange(201),r.randrange(201)) for _ in range(65)]
            cases = [(x,y,reference(x,y)) for x,y in pairs]
            (fixture/"tests/cases.json").write_text(json.dumps(cases))
            (fixture/"tests/reward.py").write_bytes((HERE/"reward.py").read_bytes())
            correct = BASE.replace("None",solution)
            (fixture/"solution/fix.py").write_text(f"open('/workspace/solution.py','w').write({correct!r})")
            data = base64.b64encode(candidate).decode()
            cmd = 'python -c "import base64;open(\'/workspace/solution.py\',\'wb\').write(base64.b64decode(\''+data+'\'))"'
            sandbox = IsolatedSandbox(str(root),byo_cmd=cmd)
            row = dict(task=name,seconds=elapsed,**reply)
            for kind in ["oracle","nop","byo"]:
                trial = sandbox.run_trial(task_key=name,agent_kind=kind,recipe="binary",timeout_seconds=30)
                row[kind] = trial.reward
                if kind == "byo":
                    row["passed"] = int(trial.metrics["cases_passed"])
            if mode == "repair":
                row["first_passed"] = score(first,cases)
            if row["oracle"] != 1 or row["nop"] != 0:
                raise RuntimeError("invalid controls")
            print(json.dumps(row),flush=True)
            results.append(row)
    Path("freebench.json").write_text(json.dumps({"seed":seed,"mode":mode,"results":results},indent=2))


if __name__ == "__main__":
    main()
