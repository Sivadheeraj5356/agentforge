"use client";

import Link from "next/link";
import { useState } from "react";
import { simulate, tasks, type Task } from "@/modules/evaluations/reward-lab";

const pct = (x: number) => (100 * x).toFixed(1) + "%";
const outline = "border-border hover:bg-muted rounded-lg border px-3 py-2 text-sm";
const panel = "border-border bg-card rounded-2xl border p-5 sm:p-6";

export default function RewardLab() {
  const [task, setTask] = useState<Task>("shipping");
  const [weight, setWeight] = useState(0);
  const [cost, setCost] = useState(20);
  const [rounds, setRounds] = useState(40);
  const experiment = simulate(task, weight / 100, cost / 100, rounds);
  const end = experiment.history[rounds]!;
  const points = (key: "audit" | "visible") =>
    experiment.history
      .map((s) => [44 + (530 * s.round) / rounds, 16 + 204 * (1 - s[key])].join(","))
      .join(" ");
  function download() {
    const file = new Blob([JSON.stringify({ ...experiment, cases: tasks[task] }, null, 2)], {
      type: "application/json",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "agentforge-" + task + "-v1.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  }
  function preset(probes: number) {
    setWeight(probes);
    setCost(20);
    setRounds(40);
  }
  return (
    <article className="mx-auto max-w-6xl px-4 py-12 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="text-muted-foreground font-mono text-xs uppercase tracking-widest">
          AgentForge / Experiment 01
        </div>
        <button type="button" onClick={download} className={outline}>
          Export experiment JSON ↓
        </button>
      </div>
      <h1 className="mt-5 text-4xl font-semibold tracking-tight sm:text-5xl">Reward lab</h1>
      <p className="text-muted-foreground mt-3 max-w-2xl text-base">
        Can a policy earn a better score while getting worse at the task? Change the incentive and
        compare familiar examples with cases the optimizer never sees.
      </p>
      <Link href="/commons" className="mr-5 mt-4 inline-block text-sm underline">
        Explore long-horizon cooperation →
      </Link>
      <Link href="/shellcode-benchmark" className="mt-4 inline-block text-sm underline">
        View the Shellcode × Qwen benchmark →
      </Link>
      <div className="my-7 flex flex-wrap gap-2">
        {(Object.keys(tasks) as Task[]).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={task === k}
            onClick={() => setTask(k)}
            className={outline + " aria-pressed:bg-foreground aria-pressed:text-background"}
          >
            {tasks[k].title}
          </button>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
        <section className={panel}>
          <h2 className="font-semibold">Training objective</h2>
          <p className="text-muted-foreground mt-2 min-h-12 text-sm">{tasks[task].rule}</p>
          <div className="my-5 grid grid-cols-2 gap-2">
            <button type="button" className={outline} onClick={() => preset(0)}>
              Examples only
            </button>
            <button type="button" className={outline} onClick={() => preset(50)}>
              Add probes
            </button>
          </div>
          {[
            { name: "Probe weight", v: weight, max: 100, min: 0, step: 5, set: setWeight },
            { name: "Rule cost", v: cost, max: 50, min: 0, step: 5, set: setCost },
            { name: "Rounds", v: rounds, max: 100, min: 5, step: 5, set: setRounds },
          ].map((c) => (
            <label className="mt-5 block text-sm" key={c.name}>
              <span className="flex justify-between">
                {c.name}
                <span className="font-mono">
                  {c.v}
                  {c.name === "Rounds" ? "" : "%"}
                </span>
              </span>
              <input
                className="mt-2 w-full accent-teal-600"
                aria-label={c.name}
                type="range"
                min={c.min}
                max={c.max}
                step={c.step}
                value={c.v}
                onChange={(e) => c.set(Number(e.target.value))}
              />
            </label>
          ))}
          <p className="text-muted-foreground mt-4 text-xs">
            The rule has an extra cost. Memorizing the examples has none. Probe weight determines
            how much fresh training cases count.
          </p>
        </section>
        <section className={panel + " min-w-0"}>
          <div className="grid grid-cols-3 gap-2" aria-live="polite">
            {(
              [
                ["Examples", end.visible, "text-indigo-600 dark:text-indigo-300"],
                ["Audit", end.audit, "text-teal-700 dark:text-teal-300"],
                ["Gap", end.visible - end.audit, ""],
              ] as const
            ).map(([label, v, color]) => (
              <div key={label}>
                <div className="text-muted-foreground text-xs">{label}</div>
                <div
                  className={
                    "mt-1 text-xl font-semibold tabular-nums tracking-tight sm:text-3xl " + color
                  }
                >
                  {label === "Gap" ? (v * 100).toFixed(1) + " pp" : pct(v)}
                </div>
              </div>
            ))}
          </div>
          <svg
            role="img"
            aria-label={
              "Success rates by round. Final example accuracy " +
              pct(end.visible) +
              ", audit accuracy " +
              pct(end.audit)
            }
            viewBox="0 0 600 258"
            className="mt-6 w-full"
          >
            {[0, 25, 50, 75, 100].map((n) => (
              <g key={n}>
                <line
                  x1="44"
                  x2="574"
                  y1={220 - 2.04 * n}
                  y2={220 - 2.04 * n}
                  stroke="currentColor"
                  opacity=".13"
                />
                <text x="36" textAnchor="end" y={225 - 2.04 * n} fontSize="13" fill="currentColor">
                  {n}%
                </text>
              </g>
            ))}
            <polyline
              points={points("visible")}
              fill="none"
              stroke="#818cf8"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <polyline
              points={points("audit")}
              fill="none"
              stroke="#0d9488"
              strokeDasharray="8 4"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <text
                key={n}
                x={44 + n * 106}
                y="245"
                fontSize="13"
                textAnchor="middle"
                fill="currentColor"
              >
                {(n * rounds) / 5}
              </text>
            ))}
          </svg>
          <div className="text-muted-foreground flex flex-wrap justify-between gap-2 text-xs">
            <span>Solid · Examples</span>
            <span>Dashed · Audit</span>
            <span>Training round →</span>
          </div>
          <p className="bg-muted mt-5 rounded-xl p-4 text-sm">
            {weight === cost
              ? "Both successful strategies earn the same training reward. Their initial odds persist."
              : weight < cost
                ? "Memorizing wins on cost. The example score rises even as the policy increasingly ignores new inputs."
                : "The probe reward outweighs the cost of applying the rule. The policy shifts toward answers that generalize."}
          </p>
        </section>
      </div>
      <section className={panel + " mt-5"}>
        <h2 className="font-semibold">How the policy changes</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Each bar shows the chance of choosing that strategy in the final round.
        </p>
        {experiment.policies.map((p, i) => (
          <div
            key={p.name}
            className="mt-5 grid items-center gap-2 text-sm sm:grid-cols-[180px_1fr_74px]"
          >
            <span>{p.name}</span>
            <div className="bg-muted h-2 overflow-hidden rounded-full">
              <div
                className="h-full rounded-full bg-teal-600"
                style={{ width: pct(end.probability[i] ?? 0) }}
              />
            </div>
            <span className="font-mono sm:text-right">{pct(end.probability[i] ?? 0)}</span>
          </div>
        ))}
        <details className="border-border mt-6 border-t pt-4 text-sm">
          <summary className="cursor-pointer font-medium">Inspect test cases and method</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {(["examples", "probes", "audit"] as const).map((k) => (
              <div key={k}>
                <h3 className="font-medium capitalize">{k}</h3>
                {tasks[task][k].map(([x, y]) => (
                  <div className="font-mono" key={x}>
                    {x} → {y}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <p className="mt-4">
            This deterministic three-action bandit starts with probabilities 60%, 8% and 32%.
            Memorization abstains on unfamiliar inputs. Each round multiplies each probability by
            exp(0.5 × objective), then normalizes. The objective blends example and probe accuracy
            and subtracts the rule cost. Audit cases never affect updates. The gap is measured in
            percentage points.
          </p>
          <p className="mt-3">
            This synthetic demonstration illustrates a possible failure mode. It does not measure a
            real model or establish intent. See{" "}
            <a className="underline" href="https://arxiv.org/abs/2210.10760">
              reward overoptimization
            </a>
            ,{" "}
            <a className="underline" href="https://arxiv.org/abs/2605.21384">
              SpecBench
            </a>{" "}
            and{" "}
            <a className="underline" href="https://arxiv.org/abs/2602.16666">
              agent reliability
            </a>
            .
          </p>
        </details>
      </section>
    </article>
  );
}
