"use client";

import { useState } from "react";
import Link from "next/link";
import catalog from "../../../../public/open-suites.json";
import runs from "../../../../public/shellcode-paired.json";
import phone from "../../../../public/phonebench.json";

const repo = "https://github.com/Sivadheeraj5356/agentforge";
const runner = "python services/evaluator/openbench/run.py";
const models = ["qwen2.5-coder:7b", "qwen2.5-coder:1.5b", "oracle", "nop"];

function totals(rows: (typeof runs)[number]["results"]) {
  return {
    solved: rows.filter((r) => r.byo === 1).length,
    passed: rows.reduce((a, b) => a + b.passed, 0),
  };
}

export default function OpenBenchmarks() {
  const [suite, setSuite] = useState("terminal-2");
  const [agent, setAgent] = useState(models[0] ?? "oracle");
  const [all, setAll] = useState(false);
  const [batch, setBatch] = useState(runs[0]?.run);
  const group = runs.filter((r) => r.run === batch);
  const active = catalog.find((s) => s.id === suite);
  const selection = active ? "--suite " + active.id : "--private /path/to/reviewed-tasks";
  const choice =
    !active && agent === "shellcode"
      ? "--shellcode"
      : agent.includes(":")
        ? "--model " + agent
        : "--control " + agent;
  const command = [
    runner,
    selection,
    choice,
    "--limit",
    all ? "0" : "1",
    "--output ~/agentforge-runs/new-run",
  ].join(" ");
  return (
    <main className="mx-auto max-w-5xl space-y-12 px-5 py-12">
      <header className="space-y-4">
        <p className="text-muted-foreground font-mono text-xs uppercase tracking-widest">
          AgentForge / Evaluation lab
        </p>
        <h1 className="text-4xl font-semibold tracking-tight">Open benchmarks</h1>
        <p className="text-muted-foreground max-w-2xl">
          Choose a versioned Harbor suite or a private task folder. Generate a command for a
          dedicated Docker worker and compare the published Shellcode experiments below.
        </p>
      </header>
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Configure a worker run</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ...catalog,
            {
              id: "private",
              name: "Private folder",
              description: "Reviewed local Harbor tasks",
              tasks: 0,
              ref: "Local only",
            },
          ].map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={item.id === suite}
              onClick={() => {
                setSuite(item.id);
                if (item.id !== "private" && agent === "shellcode") setAgent("qwen2.5-coder:7b");
              }}
              className="border-border hover:bg-muted aria-pressed:border-foreground aria-pressed:bg-muted rounded-xl border p-4 text-left"
            >
              <span className="flex justify-between gap-3 font-semibold">
                {item.name}
                <span>{item.tasks ? item.tasks + " tasks" : "Local"}</span>
              </span>
              <span className="text-muted-foreground mt-1 block text-sm">{item.description}</span>
              <span className="mt-3 block break-all font-mono text-xs">{item.ref}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label>
            Worker{" "}
            <select
              className="bg-background border-border rounded border p-2"
              value={agent}
              onChange={(e) => setAgent(e.target.value)}
            >
              {!active ? (
                <option value="shellcode">Shellcode · 7B · single text file</option>
              ) : null}
              {models.map((m) => (
                <option key={m} value={m}>
                  {m.includes(":") ? "Terminus 2 · " + m : "Control · " + m}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />{" "}
            Entire suite
          </label>
        </div>
        {!active ? (
          <p className="text-muted-foreground text-sm">
            Shellcode file mode creates one new extensionless file under /workspace. The synthetic
            control task scored 1 with the reference solution and 0 with both the unchanged starter
            and{" "}
            <a className="underline" href={repo + "/actions/runs/50822694147"}>
              Terminus 2 with 7B
            </a>
            .{" "}
            <a className="underline" href={repo + "/actions/runs/50825108895"}>
              Shellcode with 7B scored 1 on the same task
            </a>
            .
          </p>
        ) : null}
        <pre
          className="bg-muted whitespace-pre-wrap break-all rounded-lg p-4 text-sm"
          aria-live="polite"
        >
          {command}
        </pre>
        <p className="text-muted-foreground text-sm">
          Run from the repository root with Harbor 0.22.0. Use a new output directory for every run.
          Private folders require a dedicated worker with outbound traffic blocked and dependencies
          already cached. Never paste private tasks into CI.
        </p>
        <div className="flex flex-wrap gap-4 text-sm">
          <a className="underline" href={repo + "/tree/main/services/evaluator/openbench"}>
            Worker source and setup ↗
          </a>
          <a className="underline" href={repo + "/actions/runs/50821982626"}>
            Three public reference checks ↗
          </a>
          <a className="underline" href={repo + "/actions/runs/50822116349"}>
            Private-folder synthetic controls ↗
          </a>
          {active ? (
            <a
              className="underline"
              href={
                "https://hub.harborframework.com/orgs/" +
                active.ref.replace("/", "/datasets/").replace("@", "/")
              }
            >
              Suite registry ↗
            </a>
          ) : null}
        </div>
      </section>
      <section className="space-y-4" id="shellcode">
        <h2 className="text-2xl font-semibold">Shellcode × Qwen2.5-Coder</h2>
        <p className="text-muted-foreground text-sm">
          Two fresh seeds across 16 Python expression templates. Each attempt faced 100 checks after
          inference. The reference solved every task and the unchanged starter solved none. Training
          overlap is unknown. These are AgentForge tasks, separate from the Harbor suites above.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {models.slice(0, 2).map((model) => {
            const rows = runs
              .filter((r) => r.mode === "plain" && r.model === model)
              .flatMap((r) => r.results);
            const score = totals(rows);
            return (
              <div className="border-border rounded-xl border p-5" key={model}>
                <p className="font-mono text-sm">{model}</p>
                <p className="mt-3 text-3xl font-semibold">
                  {score.solved} / {rows.length} solved
                </p>
                <p className="text-muted-foreground">
                  {score.passed.toLocaleString("en-US")} of {rows.length * 100} checks passed
                </p>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-3">
          {Array.from(new Set(runs.map((r) => r.run))).map((id, i) => (
            <button
              type="button"
              key={id}
              className="border-border aria-pressed:bg-muted rounded-lg border px-3 py-2 text-sm"
              aria-pressed={id === batch}
              onClick={() => setBatch(id)}
            >
              Batch {i + 1}
            </button>
          ))}
        </div>
        <p className="text-muted-foreground font-mono text-xs">
          Seed {group[0]?.seed} · checks passed per task
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr>
                <th>Task</th>
                {group.map((g) => (
                  <th className="px-3 text-right" key={g.model + g.mode}>
                    {g.model.split(":")[1]} · {g.mode}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {group[0]?.results.map((row, i) => (
                <tr key={row.task} className="border-border border-b">
                  <th className="py-2 font-normal">{row.task}</th>
                  {group.map((g) => (
                    <td key={g.model + g.mode} className="px-3 text-right">
                      {g.results[i]?.passed}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th className="pt-3">Total / 1600</th>
                {group.map((g) => (
                  <th className="px-3 pt-3 text-right" key={g.model + g.mode}>
                    {totals(g.results).passed}
                  </th>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="text-muted-foreground text-sm">
          Batch 2 also supplied four worked examples outside the graded input range. They reduced
          the 7B total by 93 checks. Both 7B variants solved 11 tasks in that batch.
        </p>
        <div className="flex flex-wrap gap-4 text-sm">
          <a className="underline" href={repo + "/actions/runs/" + batch}>
            View selected run ↗
          </a>
          <a className="underline" download href="/shellcode-paired.json">
            All five reports ↓
          </a>
          <Link className="underline" href="/shellcode-benchmark">
            Six-task archive
          </Link>
        </div>
      </section>
      <section className="border-border space-y-3 rounded-xl border p-5">
        <h2 className="text-xl font-semibold">Android navigation · {phone.reward} / 1</h2>
        <p>
          {phone.agent} used {phone.model} to select Display from a screenshot. The {phone.device}{" "}
          verified the brightness control. No setting changed.
        </p>
        <a className="underline" href={repo + "/actions/runs/50820532202"}>
          View phone run ↗
        </a>
      </section>
    </main>
  );
}
