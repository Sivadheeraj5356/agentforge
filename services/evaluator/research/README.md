# AgentForge research runs

Run from services/evaluator with the evaluator installed (or put src on PYTHONPATH). Use a separate environment for Loop. From a parent folder containing AgentForge:

```sh
git clone https://github.com/outerloop-stack/loop upstream-loop
git -C upstream-loop checkout 91d772079d6345c6d2172f4e5e9e45042ff288a8
git clone https://github.com/outerloop-stack/teamwork-bench upstream-teamwork-bench
git -C upstream-teamwork-bench checkout afa655a7602ea8799a3741a221bf7d3e48b765a9
python -m pip install ./upstream-loop ./agentforge/services/evaluator
python -m evaluator teamwork upstream-teamwork-bench coverage --contracts all --timeout 360
python -m evaluator teamwork upstream-teamwork-bench control --seeds 43,44,45,46,47,48,49,50
python -m evaluator teamwork upstream-teamwork-bench candidate --policy bayesian --seeds 43,44,45,46,47,48,49,50
python -m evaluator paired control/trials.jsonl candidate/trials.jsonl brier_score --lower
```

This adapter runs the [official runtime](https://github.com/outerloop-stack/loop) and [benchmark](https://github.com/outerloop-stack/teamwork-bench) with local policies only. Contracts run Python on the host. Use a clean trusted checkout and an isolated environment. Raw event logs can include private seat observations. Keep them out of version control. The committed JSONL records contain only public metrics or coverage metadata.

## December 27 smoke tests

Random policy, seed 42. Of 36 entries, 34 draft and one verified contract completed. Entry 28 was marked skeleton and skipped. The 50-seat Commons simulation timed out at the short limit, then completed with 360 seconds allowed. Coverage counts trial completion only.

For contract 34, 10 seats, seeds 43–50, mean Brier score was 0.352909 for random and 0.258189 for the supplied Bayesian trader. Lower is better. Four seeds improved and four worsened. Eight seeds are too few to claim a reliable advantage. Recompute from this folder:

```sh
python -m evaluator paired random.jsonl bayesian.jsonl brier_score --lower
```

### Replication

Freezing the policies and using fresh seeds 51 through 58 reversed the result.
Mean Brier was 0.237468 for random, 0.344089 for the original Bayesian policy and
0.256670 for the honest variant. Keep the baseline. This comparison concerns market
accuracy only. It does not establish individual trader skill or model performance.
Run each policy with --seeds 51,52,53,54,55,56,57,58 and --policy random, bayesian
or honest in a fresh directory. The recorded rows are in the three *-final.jsonl files.

## Workflow evaluation

```sh
python -m evaluator research demo
python -m evaluator research compile demonstration.jsonl --budget 16
python -m evaluator research compare trials.json
python -m evaluator research handoffs handoffs.jsonl
```

The demo executes the existing release-train simulator with a partial trace, a forced-green shortcut and a complete reference policy. Only observations from the simulator count. Achieving full credit cannot automatically promote a trial.

The compiler turns reviewed demonstration outcomes into a DAG. Provide one JSON object per unit with unit, depends, kind, expected and evidence. Checks support exact values, substring containment and shallow field matching. The compare file contains spec and runs. Every run supplies id, author, contract (digest of spec) and steps. Each step supplies a positive integer cost, action and a snapshot of observations by unit. Continue, retry, handoff and stop are lower-case. A handoff needs agent and to plus a matching recipient with ack=true next round. Missing rechecks lose credit, and lost prerequisites invalidate descendants. Budget is per trace.

The first run must be base. For independent review, a reviewer provides review.by, review.approved and review.trial matching the initial report digest. Review identity and measured costs must be supplied by a trusted host. A digest detects changes but cannot authenticate people. Never give agents control of the contract, observations or review records. This is offline replay and selection, not a hosted grading service.

Sources for design choices include [Outerloop](https://github.com/outerloop-science/outerloop), [Pebble ML](https://pebbleml.com/research/latent-benchmarks/), [Gradia](https://www.gradiahq.com/solutions/agent-evaluation) and [LoopsBench](https://arxiv.org/abs/2608.00267). The handoffs utility accepts the separate [PyPI example format](https://pypi.org/project/teamwork-bench/). It does not run the 36 contracts.
