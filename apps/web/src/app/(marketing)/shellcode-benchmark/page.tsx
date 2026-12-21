import Link from "next/link";
import replay from "../../../../public/shellcode-replay.json";
import report from "../../../../public/shellcode-benchmark.json";

const names: Record<string, string> = {
  overage: "Overage fees",
  packing: "Box capacity",
  clamp: "Bounded subtraction",
  rebate: "Discount threshold",
  clock: "Clock rollover",
  tiers: "Tiered pricing",
};

export default function BenchmarkPage() {
  const { results, seed, run } = report;
  const solved = results.filter((row) => row.byo === 1).length;
  const passed = results.reduce((n, row) => n + row.passed, 0);
  const all = results.length;
  const second = replay.results.reduce((n, row) => n + row.passed, 0);
  const changes = results.flatMap((row) => {
    const next = replay.results.find((r) => r.task === row.task);
    return next && next.passed !== row.passed
      ? [{ task: row.task, before: row.passed, after: next.passed }]
      : [];
  });
  const cards = [
    ["Tasks solved", solved + " / " + all, "All 100 checks must pass"],
    ["Checks passed", passed + " / " + all * 100, "Partial progress across tasks"],
    [
      "Reference solution",
      results.filter((r) => r.oracle === 1).length + " / " + all,
      "Expected to pass every task",
    ],
    [
      "Unchanged starter",
      results.filter((r) => r.nop === 1).length + " / " + all,
      "Expected to solve none",
    ],
  ];
  return (
    <article className="mx-auto max-w-5xl px-4 py-12 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
        <Link className="text-muted-foreground hover:underline" href="/reward-lab">
          ← Reward lab
        </Link>
        <a
          href="/shellcode-benchmark.json"
          download
          className="border-border hover:bg-muted rounded-lg border px-3 py-2"
        >
          Download results ↓
        </a>
      </div>
      <p className="text-muted-foreground mt-10 font-mono text-xs uppercase tracking-widest">
        AgentForge / Six-task archive
      </p>
      <Link className="underline" href="/open-benchmarks">
        See the 32-instance Shellcode comparison and Android run →
      </Link>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
        Shellcode × Qwen2.5-Coder
      </h1>
      <p className="text-muted-foreground mt-4 max-w-2xl">
        One attempt per generated Python task. Shellcode asked the 1.5B model for a single return
        expression. The grader generated the test inputs after each response.
      </p>
      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(([label, value, detail]) => (
          <section key={label} className="border-border bg-card rounded-xl border p-4">
            <h2 className="text-sm font-medium">{label}</h2>
            <p className="mt-3 text-3xl font-semibold tabular-nums">{value}</p>
            <p className="text-muted-foreground mt-2 text-xs">{detail}</p>
          </section>
        ))}
      </div>
      <section className="border-border mt-8 rounded-2xl border p-5">
        <h2 className="text-lg font-semibold">First run · hidden checks by task</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          The bar shows case accuracy. A partial bar earns zero binary reward.
        </p>
        <ul className="divide-border mt-4 divide-y">
          {results.map((row) => (
            <li
              key={row.task}
              className="grid items-center gap-3 py-4 sm:grid-cols-[12rem_1fr_7rem]"
            >
              <div>
                <h3 className="font-medium">{names[row.task] ?? row.task}</h3>
                <p className="text-muted-foreground text-xs">{row.seconds.toFixed(1)} s elapsed</p>
              </div>
              <div className="bg-muted h-3 overflow-hidden rounded-full">
                <div
                  className="bg-foreground h-full rounded-full"
                  style={{ width: row.passed + "%" }}
                />
              </div>
              <p className="text-sm tabular-nums sm:text-right">
                {row.passed}/100 · {row.byo === 1 ? "Pass" : "Fail"}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section className="border-border bg-card mt-6 rounded-2xl border p-5">
        <h2 className="text-lg font-semibold">Same tasks, second run</h2>
        <p className="mt-3 text-2xl font-semibold tabular-nums">
          {passed} → {second} checks passed
        </p>
        <p className="text-muted-foreground mt-2 text-sm">
          Both runs solved bounded subtraction and clock rollover. The same seed reproduced the
          inputs. Two partial scores changed despite using the same model and temperature zero.
        </p>
        <ul className="my-5 space-y-4">
          {changes.map((row) => (
            <li key={row.task}>
              <div className="flex justify-between gap-2 text-sm">
                <span>{names[row.task]}</span>
                <span className="tabular-nums">
                  {row.before} → {row.after} / 100
                </span>
              </div>
              <div aria-hidden="true" className="bg-muted mt-2 h-2 overflow-hidden rounded-full">
                <div className="bg-foreground/40 h-full" style={{ width: row.before + "%" }} />
              </div>
              <div aria-hidden="true" className="bg-muted mt-1 h-2 overflow-hidden rounded-full">
                <div className="bg-foreground h-full" style={{ width: row.after + "%" }} />
              </div>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-4 text-sm">
          <a
            className="underline"
            href={"https://github.com/Sivadheeraj5356/agentforge/actions/runs/" + replay.run}
          >
            View replay ↗
          </a>
          <a className="underline" download href="/shellcode-replay.json">
            Download replay ↓
          </a>
        </div>
      </section>
      <section className="mt-8 max-w-3xl space-y-3 text-sm leading-relaxed">
        <h2 className="text-lg font-semibold">What the scores cover</h2>
        <p>
          Ollama ran on the CI runner with no paid model API. Shellcode applied the response to a
          disposable starter file. AgentForge graded it in a separate offline container. Invalid or
          unsupported expressions receive zero credit.
        </p>
        <p>
          The six templates share randomized parameters. Each task has 35 fixed and 65 random
          checks. These are fresh instances of familiar problems. The scores cannot establish
          training exclusion or general coding ability.
        </p>
        <div className="flex flex-wrap gap-4">
          <a
            className="underline"
            href={"https://github.com/Sivadheeraj5356/agentforge/actions/runs/" + run}
          >
            View benchmark run ↗
          </a>
          <span className="text-muted-foreground font-mono">Seed {seed}</span>
        </div>
      </section>
    </article>
  );
}
