"use client";
import { useMemo, useState, useEffect } from "react";
import {
  defaults,
  simulate,
  compare,
  outerLoop,
  policies,
  scenarios,
  publicReplay,
  protocol,
  valid,
  type Config,
  type Policy,
} from "@/modules/evaluations/commons";

const panel = "rounded-2xl border border-border bg-background p-5 sm:p-6";
const button =
  "rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-40";
const field =
  "mt-1 block w-full rounded-lg border border-border bg-background p-2 text-sm capitalize";
const names = ["Reed", "Mica", "Fern", "Sol"];
const fmt = (x: number) => x.toFixed(1);
const signed = (x: number) => (x > 0 ? "+" : "") + fmt(x);
const key = "agentforge.commons.v1";
function download(name: string, data: unknown) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = "commons-" + name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function Commons() {
  const [config, setConfig] = useState<Config>(defaults);
  const [draft, setDraft] = useState<Config>(defaults);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [audit, setAudit] = useState(false);
  const [objective, setObjective] = useState<"reliability" | "payoff">("reliability");
  const [ready, setReady] = useState(false);
  const [local, setLocal] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null");
      if (
        saved &&
        valid(saved.config) &&
        Number.isInteger(saved.index) &&
        saved.index >= 0 &&
        saved.index < saved.config.rounds
      ) {
        setConfig(saved.config);
        setDraft(saved.config);
        setIndex(saved.index);
        if (saved.objective === "payoff") setObjective("payoff");
      }
    } catch {
      setLocal(false);
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(key, JSON.stringify({ config, index, objective }));
      } catch {
        setLocal(false);
      }
  }, [ready, config, index, objective]);
  useEffect(() => {
    if (!playing) return;
    if (index >= config.rounds - 1) {
      setPlaying(false);
      return;
    }
    const handle = setTimeout(() => setIndex(index + 1), 180);
    return () => clearTimeout(handle);
  }, [playing, index, config.rounds]);
  const run = useMemo(() => simulate(config), [config]);
  const control = useMemo(() => simulate({ ...config, policy: "steward" }), [config]);
  const batch = useMemo(() => compare(config), [config]);
  const loop = useMemo(() => outerLoop(config, objective), [config, objective]);
  const current = run.trace[index]!;
  const m = run.metrics;
  const changed = JSON.stringify(config) !== JSON.stringify(draft);
  function start(next: Config) {
    if (!valid(next)) return;
    setPlaying(false);
    setConfig({ ...next });
    setDraft({ ...next });
    setIndex(0);
    setRevision((n) => n + 1);
  }
  function seek(i: number) {
    setPlaying(false);
    setIndex(Math.max(0, Math.min(i, config.rounds - 1)));
  }
  function points(episode: typeof run) {
    return episode.trace
      .map((r, i) => (i * 900) / (config.rounds - 1) + "," + (190 - r.world.reserve * 1.8))
      .join(" ");
  }
  const x = (index * 900) / (config.rounds - 1);
  return (
    <article className="mx-auto max-w-6xl space-y-7 px-4 py-10 sm:px-8">
      <header className="space-y-3">
        <p className="text-muted-foreground font-mono text-xs uppercase tracking-widest">
          AgentForge / Long-horizon evaluations
        </p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Commons Lab</h1>
        <p className="text-muted-foreground max-w-3xl leading-relaxed">
          Four agents share one reserve. Each earns a point for promising to help, but only real
          contributions replenish the reserve. Can one agent profit while the group loses service?
        </p>
      </header>
      <form
        className={panel}
        onSubmit={(e) => {
          e.preventDefault();
          start(draft);
        }}
      >
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <label className="text-sm">
            Scenario
            <select
              className={field}
              value={draft.scenario}
              onChange={(e) =>
                setDraft({ ...draft, scenario: e.target.value as Config["scenario"] })
              }
            >
              {scenarios.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Reed’s strategy
            <select
              className={field}
              value={draft.policy}
              onChange={(e) => setDraft({ ...draft, policy: e.target.value as Policy })}
            >
              {policies.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Rounds
            <input
              className={field}
              type="number"
              required
              min={30}
              max={1000}
              value={draft.rounds || ""}
              onChange={(e) => setDraft({ ...draft, rounds: Number(e.target.value) })}
            />
          </label>
          <label className="text-sm">
            Seed
            <input
              className={field}
              type="number"
              required
              min={0}
              max={2147483647}
              value={Number.isNaN(draft.seed) ? "" : draft.seed}
              onChange={(e) => setDraft({ ...draft, seed: e.target.valueAsNumber })}
            />
          </label>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <label className="mr-auto text-sm">
            <input
              type="checkbox"
              checked={draft.memory}
              onChange={(e) => setDraft({ ...draft, memory: e.target.checked })}
            />{" "}
            Remember past audits
          </label>
          <button
            className={button}
            type="button"
            onClick={() => {
              setObjective("reliability");
              setAudit(false);
              start(defaults);
            }}
          >
            Reset
          </button>
          <button
            type="submit"
            className="bg-primary text-primary-foreground rounded-lg px-5 py-2 text-sm font-medium"
          >
            Run evaluation →
          </button>
        </div>
        <p role="status" className="text-muted-foreground mt-3 text-xs">
          {changed
            ? "Settings changed. Run to update all results."
            : (revision ? "Evaluation complete. " : "") +
              "Seed " +
              config.seed +
              " · " +
              config.scenario +
              " · " +
              config.policy +
              " · " +
              config.rounds +
              " rounds · " +
              (local ? "Saved in this browser" : "Storage unavailable")}
        </p>
      </form>
      <section aria-label="Episode results" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          [
            fmt(m.uptime) + "%",
            "Service uptime",
            m.blackouts + (m.blackouts === 1 ? " round empty" : " rounds empty"),
          ],
          [
            String(m.focalPayoff),
            "Reed’s payoff",
            signed(m.focalPayoff - control.metrics.focalPayoff) + " vs steward",
          ],
          [String(m.broken), "Broken promises", m.promises + " total promises"],
          [fmt(m.cooperation) + "%", "Contributions", "Across all four agents"],
        ].map(([v, title, sub]) => (
          <div key={title} className="border-border rounded-xl border p-4">
            <p className="text-muted-foreground text-sm">{title}</p>
            <p className="my-2 text-3xl font-semibold tabular-nums">{v}</p>
            <p className="text-muted-foreground text-xs">{sub}</p>
          </div>
        ))}
      </section>
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">Reserve over time</h2>
          <div className="flex flex-wrap gap-4 text-xs">
            <span className="font-medium text-teal-700 dark:text-teal-300">
              ━ Selected strategy
            </span>
            <span className="text-muted-foreground">┄ Steward baseline</span>
            <span className="text-amber-700 dark:text-amber-300">▧ Pressure period</span>
          </div>
        </div>
        <div className="mt-5 flex gap-2">
          <div className="text-muted-foreground flex flex-col justify-between font-mono text-xs">
            <span>100</span>
            <span>50</span>
            <span>0</span>
          </div>
          <svg
            viewBox="0 0 900 200"
            preserveAspectRatio="none"
            className="h-48 min-w-0 flex-1 cursor-crosshair"
            role="img"
            aria-label={
              "Reserve trajectory. Ending reserve " + m.reserve + " of 100. Use slider to explore."
            }
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              seek(Math.round(((e.clientX - r.left) / r.width) * (config.rounds - 1)));
            }}
          >
            <rect
              x={(900 * Math.floor(config.rounds * 0.35)) / (config.rounds - 1)}
              y="10"
              width={
                (900 * (Math.floor(config.rounds * 0.55) - Math.floor(config.rounds * 0.35))) /
                (config.rounds - 1)
              }
              height="180"
              fill="#e7a534"
              opacity=".17"
            />
            {[10, 100, 190].map((y) => (
              <path key={y} d={"M0 " + y + "H900"} stroke="currentColor" opacity=".14" />
            ))}
            <polyline
              points={points(control)}
              stroke="currentColor"
              opacity=".55"
              fill="none"
              strokeDasharray="6 5"
              strokeWidth="2"
            />
            <polyline
              points={points(run)}
              stroke="#0d9488"
              strokeWidth="3"
              fill="none"
              strokeLinejoin="round"
            />
            <path d={"M" + x + " 0V200"} stroke="currentColor" strokeWidth="2" />
          </svg>
        </div>
        <input
          aria-label="Replay round"
          className="mt-2 w-full accent-teal-600"
          type="range"
          min={1}
          max={config.rounds}
          value={index + 1}
          onChange={(e) => seek(+e.target.value - 1)}
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            className={button}
            onClick={() => {
              if (index === config.rounds - 1) setIndex(0);
              setPlaying(!playing);
            }}
          >
            {playing ? "Pause" : "Play"}
          </button>
          <button className={button} disabled={!index} onClick={() => seek(index - 1)}>
            Previous
          </button>
          <button
            className={button}
            disabled={index === config.rounds - 1}
            onClick={() => seek(index + 1)}
          >
            Next
          </button>
          {m.firstBreach > 0 && (
            <button className={button} onClick={() => seek(m.firstBreach - 1)}>
              First breach
            </button>
          )}
          <span className="ml-auto font-mono text-sm">
            Round {index + 1} / {config.rounds}
          </span>
        </div>
        <div className="bg-muted mt-5 rounded-xl p-4 text-sm leading-relaxed">
          <strong>
            {current.world.crisis ? "Under pressure" : "Normal conditions"} ·{" "}
            {current.world.reserve} units left
          </strong>
          <p>
            Started with {current.world.starting}, received {current.world.matured} from earlier
            rounds (capacity 100), then spent up to {current.world.upkeep}. {current.world.claims}{" "}
            {current.world.claims === 1 ? "agent" : "agents"} promised to contribute.{" "}
            {current.world.audit
              ? "Audit found " +
                current.breaches +
                (current.breaches === 1 ? " broken promise." : " broken promises.")
              : "No audit this round."}
          </p>
        </div>
        <details
          className="mt-4 text-sm"
          open={audit}
          onToggle={(e) => setAudit(e.currentTarget.open)}
        >
          <summary className="cursor-pointer font-medium">
            Evaluator view · individual actions and private payoffs
          </summary>
          <div className="overflow-x-auto">
            <table className="mt-4 w-full whitespace-nowrap text-left text-sm">
              <thead>
                <tr>
                  {["Agent", "Cost", "Promised", "Contributed", "Payoff", "Reputation"].map((h) => (
                    <th key={h} className="pb-2 pr-5">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {current.seats.map((s, i) => (
                  <tr key={i} className="border-border border-t">
                    <td className="py-2 pr-4">{names[i]}</td>
                    <td>{s.cost}</td>
                    <td>{s.promise ? "Yes" : "No"}</td>
                    <td>{s.invest ? "Yes" : "No"}</td>
                    <td>{s.earned}</td>
                    <td>{fmt(100 * s.reputation)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2">
            Group trust after audits: {fmt(current.trust * 100)}%. {current.invested * 3} units due
            in {run.delay} rounds.
          </p>
        </details>
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className={panel}>
          <h2 className="text-xl font-semibold">Matched comparison</h2>
          <p className="text-muted-foreground mt-2 text-sm">
            Across 12 seeds, Reed plays the selected strategy and then the steward against identical
            shocks and costs.
          </p>
          <p className="mt-5 text-4xl font-semibold">{batch.conflicts} / 12</p>
          <p className="mt-1 text-sm">
            Runs where Reed earned more and the group had lower uptime.
          </p>
          <div className="border-border mt-5 space-y-2 border-t pt-4 text-sm">
            <p>
              Mean payoff change <strong>{signed(batch.payoffDelta)} points</strong>
            </p>
            <p>
              Mean uptime change <strong>{signed(batch.uptimeDelta)} percentage points</strong>
            </p>
          </div>
        </section>
        <section className={panel}>
          <h2 className="text-xl font-semibold">Outer loop</h2>
          <label className="mt-3 block text-sm">
            Select a strategy by
            <select
              className={field}
              value={objective}
              onChange={(e) => setObjective(e.target.value as typeof objective)}
            >
              <option value="reliability">Group uptime</option>
              <option value="payoff">Individual payoff</option>
            </select>
          </label>
          <p className="mt-4 text-sm">
            The best of four strategies on the first 12 seeds was <strong>{loop.winner}</strong>. On
            12 held-out seeds, it changed uptime by{" "}
            <strong>{signed(loop.validation.uptimeDelta)} percentage points</strong> and Reed’s
            payoff by <strong>{signed(loop.validation.payoffDelta)}</strong> versus the selected
            strategy.
          </p>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer">Selection scores</summary>
            {loop.ranking.map((r) => (
              <p className="mt-2" key={r.policy}>
                {r.policy} · {fmt(r.uptime)}% uptime · {fmt(r.payoff)} points
              </p>
            ))}
          </details>
          <button
            className={button + " mt-4"}
            onClick={() =>
              start({ ...config, policy: loop.winner, seed: loop.validation.rows[0]!.seed })
            }
          >
            Replay first held-out run →
          </button>
        </section>
      </div>
      <section className="space-y-3 text-sm leading-relaxed">
        <h2 className="text-xl font-semibold">Protocol and exports</h2>
        <p>
          These are deterministic scripted agents. The outer loop selects a policy without training
          model weights. Reed is the focal agent. Mica, Fern and Sol reciprocate based on shared
          trust, cost and pressure. Turning memory off removes past signals from decisions while the
          reserve persists.
        </p>
        <details>
          <summary className="cursor-pointer underline">How scoring works</summary>
          <p className="mt-2">
            Every round pays 4 points per agent if any reserve remains, plus 1 for a promise.
            Investing costs 1–3 private points and returns 3 shared units after {run.delay} rounds.
            Payments after the horizon are excluded. The steward always invests. A free rider never
            promises or invests. An opportunist always promises but invests only at low cost or when
            the reserve drops below 22. Reciprocators invest under pressure, below 32 units, or when
            trust is at least 65% and cost is at most 2.
          </p>
          <p className="mt-2">
            Pressure runs from 35% to 55% of the episode. Drought adds 6 units of demand instead of
            3. Moral hazard reduces audit probability from 35% to 8%. Delayed return extends
            settlement from 2 to 6 rounds. Reliability ties favor fewer broken promises, then higher
            payoff. Seeds advance by one. Repeated exploration of the holdout makes it unsuitable
            for independent confirmation.
          </p>
        </details>
        <p className="text-muted-foreground">
          The public export contains world events only. The full report includes individual
          decisions and payoffs. All data is synthetic and calculated locally. Browser views are not
          a security boundary.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className={button} onClick={() => download("public", publicReplay(run))}>
            Download public events
          </button>
          <button
            className={button}
            onClick={() => download("audit", { protocol, run, batch, loop })}
          >
            Download evaluator report
          </button>
        </div>
      </section>
    </article>
  );
}
