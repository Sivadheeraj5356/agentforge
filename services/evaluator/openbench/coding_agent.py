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
        return "2.2"

    async def setup(self, environment):
        pass

    async def run(self, instruction, environment, context):
        messages = [
            {"role": "system", "content": (
                "You are a coding agent working in a disposable offline container. "
                "Reply with a single executable bash script each turn. No explanations. Keep each script under 400 tokens. Split long edits into chunks. "
                "First inspect the working directory and read relevant source files. Then make actual edits and run a focused test. "
                "Use heredocs for edits. Preserve tests. Never read hidden tests or oracle, "
                "alter evaluation files, or access the network. Reply DONE when finished. "
                "You have 8 turns. Implement by turn 4. Confirm files changed and run focused tests before DONE. Avoid broad recursive scans.")},
            {"role": "user", "content": instruction[:11500]},
        ]
        for step in range(8):
            proc = await asyncio.create_subprocess_exec(
                "bun", str(Path(__file__).with_name("turn.ts")),
                stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE)
            try:
                output, _ = await asyncio.wait_for(proc.communicate(json.dumps(messages).encode()), 490)
            finally:
                if proc.returncode is None:
                    proc.kill()
                    await proc.wait()
            if proc.returncode:
                raise RuntimeError("Inference failed")
            script = json.loads(output).strip()
            block = re.search(r"```(?:bash|sh|shell)?\s*\n(.*?)```", script, re.S)
            if script.startswith("```") and not block:
                messages.append({"role":"user","content":"Your code was truncated. Split it into shorter runnable chunks."})
                continue
            if block:
                script = block.group(1).strip()
            if script == "DONE":
                if step >= 3:
                    break
                messages.extend([{"role":"assistant","content":"DONE"},
                                 {"role":"user","content":"Verify the actual edits and run a focused local check. Supply executable shell commands."}])
                continue
            if not script or len(script) > 8000:
                raise ValueError("Missing or oversized action")
            try:
                result = await environment.exec(command=script, timeout_sec=120)
                status = result.return_code
                text = (result.stdout or "") + (result.stderr or "")
                if len(text) > 2600:
                    text = text[:1400] + "\n[truncated]\n" + text[-1200:]
            except RuntimeError as error:
                if "command timed out" not in str(error).lower():
                    raise
                status = 124
                text = "Timeout. Inspect partial changes and try a smaller focused command."
            feedback = f"Exit {status}. Turns left {7-step}.\n" + text
            messages.extend([{"role":"assistant","content":script},{"role":"user","content":feedback}])
            messages = messages[:2] + messages[2:][-6:]
            with (self.logs_dir / "progress.jsonl").open("a") as log:
                log.write(json.dumps({"step":step+1,"exit":status})+"\n")
