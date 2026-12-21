"""Shellcode chat loop for isolated, reviewed public coding tasks."""
import asyncio
import json
from pathlib import Path
import re
from harbor.agents.base import BaseAgent


class CodingAgent(BaseAgent):
    @staticmethod
    def name():
        return "shellcode-coding"

    def version(self):
        return "2.0"

    async def setup(self, environment):
        pass

    async def run(self, instruction, environment, context):
        messages = [
            {"role": "system", "content": (
                "You are a coding agent working in a disposable offline container. "
                "Reply with a single executable bash script each turn. No explanations. "
                "Inspect relevant files briefly, implement the solution, then test it. "
                "Use heredocs for edits. Preserve tests. Never read hidden tests or oracle, "
                "alter evaluation files, or access the network. Reply DONE when finished. "
                "You have 8 turns, aim to implement by turn 4.")},
            {"role": "user", "content": instruction[:11500]},
        ]
        for step in range(8):
            proc = await asyncio.create_subprocess_exec(
                "bun", str(Path(__file__).with_name("turn.ts")),
                stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE)
            try:
                output, _ = await asyncio.wait_for(proc.communicate(json.dumps(messages).encode()), 280)
            finally:
                if proc.returncode is None:
                    proc.kill()
                    await proc.wait()
            if proc.returncode:
                raise RuntimeError("Inference failed")
            script = json.loads(output).strip()
            block = re.search(r"```(?:bash|sh|shell)?\s*\n(.*?)```", script, re.S)
            if block:
                script = block.group(1).strip()
            if script == "DONE":
                break
            if not script or len(script) > 8000:
                raise ValueError("Missing or oversized action")
            result = await environment.exec(command=script, timeout_sec=40)
            feedback = f"Exit {result.return_code}. Turns left {7-step}.\n" + ((result.stdout or "") + (result.stderr or ""))[:2400]
            messages.extend([{"role":"assistant","content":script},{"role":"user","content":feedback}])
            messages = messages[:2] + messages[2:][-6:]
            (self.logs_dir / "progress.jsonl").open("a").write(json.dumps({"step":step+1,"exit":result.return_code})+"\n")
