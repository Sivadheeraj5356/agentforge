# Commons v1

Use /commons for the local simulator, paired strategy comparison and outer loop.
For an external policy, run this from the repository root with Node 24 and Python 3.11+.

```sh
python services/evaluator/commons/example.py
```

Replace decide(view) with a policy or a model call. The example prints the
metrics and removes its temporary report. To retain the full evaluator trace,
invoke the environment with an unused private report path.

```sh
node services/evaluator/commons/stdio.mts report.json 42 120 drought on
```

Arguments after the path are seed, horizon (30?1000), scenario (drought,
"moral hazard", "delayed return"), and memory (on or off). Each round emits
one JSON object on stdout. Respond on stdin with exactly one line like
`{"promise":true,"invest":false}`. The adapter rejects malformed actions.
No scores or individual peer data are returned on the observation stream.
Memory off resets the environment's remembered signals and does not erase
state held by an external policy. Keep the evaluator file away from the policy.
For untrusted agents use an isolated worker and a trusted pipe relay. Local
processes and the web replay do not provide tamper-resistant grading.

Four simultaneous actors start with 60 units (capacity 100). Matured
contributions arrive before the observation. Each investment returns 3 units
after 2 or 6 rounds. Upkeep is deducted after decisions. At zero reserve,
all agents lose that round's 4 service points. Promises add one point even
if broken. Each contribution costs 1?3 points. On an audit, team trust
moves 70% toward the fraction of promises kept. Individual reputations
move 65% toward observed fulfillment for those promising. Only team trust
affects the scripted reciprocators. First breach uses zero for no breach.

All strategies see matching world draws for each seed. The outer loop ranks
four fixed policies over 12 consecutive seeds, then compares the selected
one to the configured strategy on the next 12. These are synthetic policy
search results. They do not measure learned model behavior. Reusing the
holdout to tune policies requires a fresh evaluation block.
