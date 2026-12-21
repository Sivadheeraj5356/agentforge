"""Use Shellcode for the visual decision and phone-use for guarded execution."""
import base64
import json
from pathlib import Path
import subprocess
from unittest.mock import patch

import vision_smoke


class ShellcodeVision:
    def __init__(self, **kwargs):
        if kwargs["model"] != "qwen2.5vl:3b":
            raise ValueError("Unexpected phone model")

    def step(self, *, system, history, screenshot_png, screen_text):
        if history or not screenshot_png:
            raise ValueError("Expected one screenshot")
        data = dict(system=system, image=base64.b64encode(screenshot_png).decode(), prompt=screen_text)
        return json.loads(subprocess.check_output(
            ["bun", str(Path(__file__).with_name("vision.ts"))],
            input=json.dumps(data).encode(), timeout=315,
        ))


if __name__ == "__main__":
    with patch.object(vision_smoke, "OpenAICompatibleClient", ShellcodeVision):
        vision_smoke.main()
    Path("phonebench.json").write_text(json.dumps(dict(
        agent="Shellcode", device="phone-use Android 29 emulator", model="qwen2.5vl:3b",
        task="navigate-display", brightness_control_visible=True, reward=1,
    )))
