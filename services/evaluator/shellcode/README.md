# Shellcode offline SQL repair

The tool implementation and license come from [Shellcode](https://github.com/Sivadheeraj5356/shellcode/tree/0528ccd828e3a10886d5b2a2d44b5ce561961470/packages/core/src). The offline policy is specific to this integration. It uses the real read and edit tools, parses Python without importing submissions and checks SQL syntax with an in-memory SQLite planner.

This is a deterministic diagnostic baseline for unpaginated reads. The development task was visible during implementation. Scores are in-sample and cannot establish general coding ability. A standalone OFFSET can be intentional on other databases. Use this policy only on disposable benchmark workspaces. Explicit worker commands take priority. No external model, hidden tests or reference solutions are used.

Run locally with Bun and Python 3 using a disposable copy of a task environment as the argument to agent.ts. The built-in image uses /workspace by default.
