"""One Python source file. Only evaluate generated code inside the Harbor task."""
import ast
import asyncio
import base64
import json
from pathlib import Path
import re
from harbor.agents.base import BaseAgent


def signature(source):
    return {n.name for n in ast.parse(source).body if isinstance(n,(ast.FunctionDef,ast.ClassDef))}


def examples(instruction):
    pairs = []
    for line in instruction.splitlines():
        if "->" in line:
            matches = re.findall(r'"([a-zA-Z ]+)"',line)
            if len(matches) >= 2:
                pairs.append((matches[0],matches[-1]))
    return pairs


class PythonEdit(BaseAgent):
    @staticmethod
    def name():
        return "shellcode-python"

    def version(self):
        return "1.0"

    async def setup(self, environment):
        pass

    async def run(self, instruction, environment, context):
        match = re.search(r"modify the supplied files: ([a-zA-Z_][a-zA-Z_0-9]*\.py)\s*$", instruction,re.M)
        if not match:
            raise ValueError("Expected one Python starter")
        path = match.group(1)
        source = (await environment.exec(command="cat "+path)).stdout
        names = signature(source)
        if not names:
            raise ValueError("No public API")
        tests = []
        if len(names)==1:
            fn = next(iter(names))
            tests = [f"assert {fn}({a!r}) == {b!r}, {a!r}" for a,b in examples(instruction)]
        messages = [{"role":"system","content":"Return only complete runnable Python source code, no explanations. Preserve the API and handle all edge cases. Use standard library only. Keep under 540 tokens."},
                    {"role":"user","content":instruction+"\nStarter file:\n"+source}]
        for step in range(2):
            proc = await asyncio.create_subprocess_exec(
                "bun", str(Path(__file__).with_name("turn.ts")),
                stdin=asyncio.subprocess.PIPE,stdout=asyncio.subprocess.PIPE)
            try:
                raw,_ = await asyncio.wait_for(proc.communicate(json.dumps(messages).encode()),490)
            finally:
                if proc.returncode is None:
                    proc.kill()
                    await proc.wait()
            if proc.returncode:
                raise RuntimeError("Inference failed")
            response=json.loads(raw).strip()
            code=re.sub(r"^\s*```(?:python|py)?\s*|\s*```\s*$","",response)
            try:
                if not names <= signature(code):
                    raise ValueError("Restore all original public names")
                data=base64.b64encode(code.encode()).decode()
                cmd=f"python3 -c \"import base64;open('{path}','wb').write(base64.b64decode('{data}'))\""
                cmd+=" && python3 - <<'CHECK'\nfrom "+path[:-3]+" import *\n"+"\n".join(tests)+"\nCHECK"
                result=await environment.exec(command=cmd,timeout_sec=20)
                error=(result.stderr or result.stdout or "check failed")[-600:] if result.return_code else ""
            except (SyntaxError,ValueError) as e:
                error=str(e)
            with (self.logs_dir/"progress.jsonl").open("a") as f:
                f.write(json.dumps(dict(step=step+1,examples=len(tests),passed=not error))+"\n")
            if not error:
                break
            messages.extend([{"role":"assistant","content":response},{"role":"user","content":"Repair this issue and return full code: "+error}])
