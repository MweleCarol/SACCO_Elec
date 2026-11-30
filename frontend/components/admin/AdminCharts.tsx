"use client";

import Link from "next/link";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Election, Turnout } from "@/types/api";
import { formatDateTime } from "@/lib/electionStatus";

// Charts on the administrator's dashboard. Each is a single measure, so one
// hue, no legend box (the heading names it), value labels on the bars, and a
// hidden table with the same numbers for screen readers. The member chart is
// a part-to-whole bar with three categories: labelled segments + a legend
// that repeats every number, so colour is never the only cue.
// The bar charts are hidden from assistive technology and keyboard focus
// (accessibilityLayer off): the same numbers are in the tables.
// Colours: validated categorical slots 1–3 (blue, orange, aqua).
const BLUE = "#257de0";
const ORANGE = "#f47230";
const AQUA = "#00b894";
const AXIS = "#6b7280";
const GRID = "#e3e6eb";
const n = (x: number) => x.toLocaleString("en-KE");

function TooltipBox({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-bold text-[var(--sevs-navy)]">{title}</p>
      {lines.map((l) => (
        <p key={l} className="text-[var(--sevs-text-body)]">{l}</p>
      ))}
    </div>
  );
}

// ---- Elections by stage (horizontal bars) ----
export function ElectionStageChart({ rows }: { rows: { label: string; count: number }[] }) {
  const total = rows.reduce((s, r) => s + r.count, 0);
  if (total === 0) return <p className="mt-3 text-sm text-[var(--sevs-text-body)]">No elections yet.</p>;
  return (
    <>
      <div aria-hidden="true" className="mt-2 h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart accessibilityLayer={false} data={rows} layout="vertical" margin={{ top: 4, right: 32, bottom: 4, left: 8 }} barCategoryGap={10}>
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis type="number" allowDecimals={false} tick={{ fill: AXIS, fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="label" width={110} tick={{ fill: "#374151", fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: "rgba(37,125,224,0.06)" }}
              content={({ active, payload }) =>
                active && payload?.[0] ? (
                  <TooltipBox title={String(payload[0].payload.label)} lines={[`${payload[0].payload.count} election${payload[0].payload.count === 1 ? "" : "s"}`]} />
                ) : null
              }
            />
            <Bar dataKey="count" fill={BLUE} radius={[0, 4, 4, 0]} maxBarSize={22}>
              <LabelList dataKey="count" position="right" style={{ fill: "#374151", fontSize: 12, fontWeight: 600 }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Elections by stage</caption>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}><th scope="row">{r.label}</th><td>{r.count}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

// ---- Members by account status (one segmented bar) ----
export function MemberStatusBar({ registered, pending, blocked }: { registered: number; pending: number; blocked: number }) {
  const total = registered + pending + blocked;
  if (total === 0) return <p className="mt-3 text-sm text-[var(--sevs-text-body)]">No members yet. Import them from the SACCO&apos;s export.</p>;
  const parts = [
    { label: "Registered a login", value: registered, color: BLUE },
    { label: "Not registered yet", value: pending, color: ORANGE },
    { label: "Suspended or deactivated", value: blocked, color: AQUA },
  ];
  const pct = (v: number) => Math.round((v / total) * 100);
  return (
    <div className="mt-3">
      <div
        role="img"
        aria-label={`Members: ${parts.map((p) => `${p.label} ${n(p.value)} (${pct(p.value)}%)`).join(", ")}.`}
        className="flex h-6 w-full gap-[2px] overflow-hidden rounded-md bg-white"
      >
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <div
              key={p.label}
              title={`${p.label}: ${n(p.value)} (${pct(p.value)}%)`}
              style={{ width: `${(p.value / total) * 100}%`, background: p.color }}
              className="h-full first:rounded-l-md last:rounded-r-md"
            />
          ))}
      </div>
      <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-3">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2 text-[var(--sevs-text-body)]">
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
            <span>
              {p.label}: <strong>{n(p.value)}</strong> <span className="text-[var(--sevs-text-muted)]">({pct(p.value)}%)</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---- Turnout of recent elections (vertical bars, 0–100%) ----
export function TurnoutChart({ rows }: { rows: { election: Election; turnout?: Turnout }[] }) {
  const data = rows
    .filter((r) => r.turnout && r.turnout.turnoutPercent !== null)
    .map((r) => ({
      id: r.election.id,
      name: r.election.name,
      short: r.election.name.length > 14 ? `${r.election.name.slice(0, 13)}…` : r.election.name,
      percent: r.turnout!.turnoutPercent!,
      votes: r.turnout!.votesCast,
      eligible: r.turnout!.eligibleVoters ?? 0,
    }));
  if (data.length === 0) return <p className="mt-3 text-sm text-[var(--sevs-text-body)]">Turnout appears here once an election&apos;s voting has closed.</p>;
  return (
    <>
      <div aria-hidden="true" className="mt-2 h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart accessibilityLayer={false} data={data} margin={{ top: 20, right: 8, bottom: 4, left: -12 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="short" tick={{ fill: AXIS, fontSize: 11 }} axisLine={{ stroke: GRID }} tickLine={false} interval={0} />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} tick={{ fill: AXIS, fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: "rgba(37,125,224,0.06)" }}
              content={({ active, payload }) => {
                const d = active ? payload?.[0]?.payload : null;
                return d ? <TooltipBox title={d.name} lines={[`${d.percent}% turnout`, `${n(d.votes)} of ${n(d.eligible)} eligible members voted`]} /> : null;
              }}
            />
            <Bar dataKey="percent" fill={BLUE} radius={[4, 4, 0, 0]} maxBarSize={40} minPointSize={2}>
              <LabelList dataKey="percent" position="top" formatter={(v) => `${v}%`} style={{ fill: "#374151", fontSize: 12, fontWeight: 600 }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs font-bold text-[var(--sevs-navy)]">Show as a table</summary>
        <table className="mt-2 w-full text-left text-sm">
          <caption className="sr-only">Turnout of recent elections</caption>
          <thead className="text-xs text-[var(--sevs-text-muted)]">
            <tr><th scope="col" className="py-1">Election</th><th scope="col" className="py-1 text-right">Voted</th><th scope="col" className="py-1 text-right">Turnout</th></tr>
          </thead>
          <tbody className="divide-y divide-[var(--sevs-border)]">
            {data.map((d) => (
              <tr key={d.id}>
                <th scope="row" className="py-1 font-normal"><Link href={`/results/${d.id}`} className="hover:underline">{d.name}</Link></th>
                <td className="py-1 text-right">{n(d.votes)} of {n(d.eligible)}</td>
                <td className="py-1 text-right font-semibold">{d.percent}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

// ---- Turnout so far, for elections where voting is open (meters) ----
// One meter per election rather than a chart: each is a single share of a
// known whole, read on its own. Numbers are written next to each bar.
export function LiveTurnoutMeters({ rows }: { rows: { election: Election; turnout?: Turnout }[] }) {
  if (rows.length === 0) return <p className="mt-3 text-sm text-[var(--sevs-text-body)]">No election is open for voting right now.</p>;
  return (
    <ul className="mt-3 space-y-4">
      {rows.map(({ election: e, turnout: t }) => {
        const pct = t?.turnoutPercent ?? null;
        return (
          <li key={e.id}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
              <Link href={`/results/${e.id}`} className="min-w-0 truncate font-semibold text-[var(--sevs-navy)] hover:underline">{e.name}</Link>
              <span className="text-[var(--sevs-text-body)]">
                {t ? (
                  <>
                    <strong>{n(t.votesCast)}</strong>
                    {t.eligibleVoters !== null && <> of {n(t.eligibleVoters)}</>} voted{pct !== null && <> · <strong>{pct}%</strong></>}
                  </>
                ) : (
                  "Loading…"
                )}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`Turnout so far: ${e.name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct ?? 0}
              aria-valuetext={t ? `${n(t.votesCast)} voted${pct !== null ? `, ${pct}%` : ""}` : "Loading"}
              className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-gray-100"
            >
              <div className="h-full rounded-full" style={{ width: `${Math.min(pct ?? 0, 100)}%`, background: BLUE }} />
            </div>
            <p className="mt-1 text-xs text-[var(--sevs-text-muted)]">Closes {formatDateTime(e.endDate)}</p>
          </li>
        );
      })}
    </ul>
  );
}


// ---- Audit activity per day (stacked: succeeded / failed) ----
// Two series, so a legend; failures use the critical red and are also
// listed in the table, so colour is never the only cue.
const RED = "#d93838";
export function AuditActivityChart({ days }: { days: { date: string; success: number; failure: number }[] }) {
  const label = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-KE", { day: "numeric", month: "short" });
  const data = days.map((d) => ({ ...d, label: label(d.date) }));
  return (
    <>
      <ul className="mt-2 flex flex-wrap gap-4 text-xs text-[var(--sevs-text-body)]" aria-hidden="true">
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: BLUE }} /> Succeeded</li>
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: RED }} /> Failed or refused</li>
      </ul>
      <div aria-hidden="true" className="mt-2 h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart accessibilityLayer={false} data={data} margin={{ top: 8, right: 8, bottom: 4, left: -8 }} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={{ fill: AXIS, fontSize: 11 }} axisLine={{ stroke: GRID }} tickLine={false} interval="preserveStartEnd" minTickGap={12} />
            <YAxis allowDecimals={false} tick={{ fill: AXIS, fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: "rgba(37,125,224,0.06)" }}
              content={({ active, payload }) => {
                const d = active ? payload?.[0]?.payload : null;
                return d ? <TooltipBox title={d.label} lines={[`${n(d.success)} succeeded`, `${n(d.failure)} failed or refused`]} /> : null;
              }}
            />
            <Bar dataKey="success" stackId="a" fill={BLUE} maxBarSize={28} />
            <Bar dataKey="failure" stackId="a" fill={RED} radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs font-bold text-[var(--sevs-navy)]">Show as a table</summary>
        <table className="mt-2 w-full text-left text-sm">
          <caption className="sr-only">Audit entries per day</caption>
          <thead className="text-xs text-[var(--sevs-text-muted)]">
            <tr><th scope="col" className="py-1">Day</th><th scope="col" className="py-1 text-right">Succeeded</th><th scope="col" className="py-1 text-right">Failed or refused</th></tr>
          </thead>
          <tbody className="divide-y divide-[var(--sevs-border)]">
            {data.map((d) => (
              <tr key={d.date}>
                <th scope="row" className="py-1 font-normal">{d.label}</th>
                <td className="py-1 text-right">{n(d.success)}</td>
                <td className="py-1 text-right font-semibold">{n(d.failure)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}