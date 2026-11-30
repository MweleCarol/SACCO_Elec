"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// Candidates per position, stacked by where each application stands. Three
// series, so a legend above the chart; every number is also in the position
// table under it, so colour is never the only cue. Hidden from assistive
// technology (accessibilityLayer off) because that table carries the data.
// Colours: validated categorical slots 1–3 (blue, orange, aqua).
const BLUE = "#257de0";
const ORANGE = "#f47230";
const AQUA = "#00b894";
const AXIS = "#6b7280";
const GRID = "#e3e6eb";

export interface PositionCounts {
  name: string;
  seats: number;
  approved: number;
  pending: number;
  notStanding: number; // rejected or withdrawn
}

const SERIES = [
  { key: "approved", label: "Approved", color: BLUE },
  { key: "pending", label: "Awaiting review", color: ORANGE },
  { key: "notStanding", label: "Rejected or withdrawn", color: AQUA },
] as const;

export function CandidatesByPositionChart({
  rows,
}: {
  rows: PositionCounts[];
}) {
  const height = Math.max(120, rows.length * 44 + 40);
  return (
    <>
      <ul
        className="flex flex-wrap gap-4 text-xs text-[var(--sevs-text-body)]"
        aria-hidden="true"
      >
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-sm"
              style={{ background: s.color }}
            />{" "}
            {s.label}
          </li>
        ))}
      </ul>
      <div aria-hidden="true" className="mt-2" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            accessibilityLayer={false}
            data={rows}
            layout="vertical"
            margin={{ top: 4, right: 16, bottom: 4, left: 8 }}
            barCategoryGap="28%"
          >
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis
              type="number"
              allowDecimals={false}
              tick={{ fill: AXIS, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={130}
              tick={{ fill: AXIS, fontSize: 12 }}
              axisLine={{ stroke: GRID }}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "rgba(37,125,224,0.06)" }}
              content={({ active, payload }) => {
                const d = active
                  ? (payload?.[0]?.payload as PositionCounts | undefined)
                  : undefined;
                return d ? (
                  <div className="rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2 text-xs shadow-md">
                    <p className="font-bold text-[var(--sevs-navy)]">
                      {d.name} ({d.seats} seat{d.seats === 1 ? "" : "s"})
                    </p>
                    <p className="text-[var(--sevs-text-body)]">
                      {d.approved} approved
                    </p>
                    <p className="text-[var(--sevs-text-body)]">
                      {d.pending} awaiting review
                    </p>
                    <p className="text-[var(--sevs-text-body)]">
                      {d.notStanding} rejected or withdrawn
                    </p>
                  </div>
                ) : null;
              }}
            />
            {SERIES.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                stackId="c"
                fill={s.color}
                stroke="#ffffff"
                strokeWidth={2}
                maxBarSize={26}
                radius={i === SERIES.length - 1 ? [0, 4, 4, 0] : 0}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
