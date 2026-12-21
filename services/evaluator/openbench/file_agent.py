"""Single-file private task agent. Never execute generated commands."""
import asyncio
import base64
import re
import tempfile
from pathlib import Path
from harbor.agents.base import BaseAgent


class ShellcodeFileAgent(BaseAgent):
    @staticmethod
    def name():
        return "shellcode-file"

    def version(self):
        return "1.0.0"

    async def setup(self, environment):
        pass

    async def run(self, instruction, environment, context):
        targets = set(re.findall(r"/workspace/([A-Za-z0-9_-]{1,64})(?=[\s,;]|\.(?:\s|$)|$)", instruction))
        if len(targets) != 1 or len(instruction) > 4096:
            raise ValueError("Expected one extensionless workspace output")
        target = targets.pop()
        with tempfile.TemporaryDirectory() as directory:
            process = await asyncio.create_subprocess_exec(
                "bun", str(Path(__file__).with_name("file_agent.ts")), cwd=directory,
                stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
            )
            try:
                await asyncio.wait_for(process.communicate(instruction.encode()), 200)
            finally:
                if process.returncode is None:
                    process.kill()
                    await process.wait()
            if process.returncode:
                raise RuntimeError("Shellcode failed")
            payload = Path(directory, "answer").read_bytes()
        if not 0 < len(payload) <= 4096:
            raise ValueError("Expected bounded output")
        encoded = base64.b64encode(payload).decode()
        # Exclusive creation inside the task container. Neither content nor paths become commands.
        result = await environment.exec(command=(
            "python3 -c \"import base64; open('/workspace/" + target +
            "','xb').write(base64.b64decode('" + encoded + "'))\""
        ))
        if result.return_code:
            raise RuntimeError("Cannot create output")
