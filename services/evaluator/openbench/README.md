# Open suite worker

Use a disposable Linux Docker worker with Python 3.12. Install Harbor with
`python -m pip install harbor==0.22.0`. Run from the AgentForge repository root.
The web configurator at /open-benchmarks generates the command. Add --plan to
inspect arguments without starting Docker. Use a fresh output directory each time.

```sh
python services/evaluator/openbench/run.py --suite terminal-2 --sample --control oracle --output ~/runs/terminal
python services/evaluator/openbench/run.py --suite swe-verified --sample --control oracle --output ~/runs/swe
python services/evaluator/openbench/run.py --suite aider --sample --control oracle --output ~/runs/aider
```

The registry revisions and sample IDs are in apps/web/public/open-suites.json.
Sample controls verify the reference solution on one task. Use --limit 0 without
--sample to run a full dataset. Check disk capacity, runtime and licenses first.
Treat these as Harbor adapter runs. Never report controls as agent scores.

## Private evaluations

Only run trusted, reviewed task folders. Tasks, Docker builds, agents and verifiers
can run code. Use a disposable worker with a clean home directory, no credentials
and outbound network access blocked for both the host and containers. Pre-cache
images, packages and local Ollama weights before attaching confidential data.
The CLI does not enforce an operating system firewall. Use a loopback-only
Ollama server with cloud access disabled. Ensure any model alias maps to local weights.
Never use public Actions for private inputs. The included CI workflow constructs
a synthetic task from scratch and accepts no user files.

```sh
python services/evaluator/openbench/run.py --private /mnt/tasks --control oracle --output ~/runs/reference --limit 0
python services/evaluator/openbench/run.py --private /mnt/tasks --control nop --output ~/runs/unchanged --limit 0
python services/evaluator/openbench/run.py --private /mnt/tasks --model qwen2.5-coder:7b --output ~/runs/coder --limit 0
```

A local model:tag selects Terminus 2 with Ollama. The model must support the
task and fit in local memory. Compare runs on the same task version and selection.
Keep all logs and summary.json private. Harbor traces can contain complete
instructions, generated code and model outputs. No upload flag is passed.

## Reproduce the separate Shellcode experiments

Use the Free model benchmark workflow with either seed 51655710592365 or
278953033166300. The current workflow adds an example-assisted arm to the
two plain models. Seeds reproduce task inputs, while inference may vary.
The phonebench workflow checks a single Android navigation action with pinned
Shellcode and phone-use revisions. These workflows use public synthetic data.

## Shellcode single-file tasks

Install Bun 1.3.14 and check out the public Shellcode client into an untracked
client directory at the repository root before isolating the worker.

```sh
git clone https://github.com/Sivadheeraj5356/shellcode.git client
git -C client checkout 532b2a24bda913bce55985376f47ed3266204da1
ollama pull qwen2.5-coder:7b
python services/evaluator/openbench/run.py --private /mnt/tasks --shellcode --output ~/runs/file
```

Use this mode for short text-output tasks only. Provide a single new extensionless
path such as /workspace/answer in the instruction. The container needs Python 3.
The client writes one temporary answer via the Shellcode tool, then the adapter
creates the destination exclusively. Existing files cannot be replaced. No model
commands are executed. Use Terminus 2 for interactive terminal tasks.
