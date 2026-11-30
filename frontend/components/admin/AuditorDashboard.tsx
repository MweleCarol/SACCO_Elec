"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  KeyRound,
  ScrollText,
  ShieldAlert,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useAuditCount, useAuditLogs, useAuditStats } from "@/hooks/useAudit";
import { useElectionList } from "@/hooks/useElections";
import { useOpenInsightCounts } from "@/hooks/useAi";
import { actionLabel, SENSITIVE_ACTIONS } from "@/lib/auditActions";
import { formatDateTime } from "@/lib/electionStatus";
import { formatRoleLabel } from "@/lib/format";
import { StatCard } from "@/components/dashboard/StatCard";
import { ChainCheckCard } from "@/components/auditor/ChainCheckCard";
import { AuditActivityChart } from "@/components/admin/AdminCharts";

const n = (x: number | undefined) =>
  x === undefined ? "…" : x.toLocaleString("en-KE");
const dayStart = (daysAgo: number) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d;
};
const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// The auditor's home: is the trail intact, what has been happening, which
// sensitive changes to look at, and which elections to check. Every number
// opens the audit log already filtered to it.
export function AuditorDashboard() {
  const { user } = useAuth();
  const stats = useAuditStats(14);
  const week = dayStart(6);
  const today = dayStart(0);
  const sensitive = useAuditLogs(
    { action: SENSITIVE_ACTIONS.join(","), dateFrom: week.toISOString() },
    1,
    8,
  );
  const failedSignIns = useAuditCount({
    action: "LOGIN_FAILED,LOGIN_BLOCKED,MFA_VERIFICATION_FAILED",
    dateFrom: today.toISOString(),
  });
  const elections = useElectionList();
  const insights = useOpenInsightCounts();
  if (!user) return null;

  const s = stats.data;
  const finished = (elections.data ?? [])
    .filter((e) => e.resultsPublishedAt || e.status === "CLOSED")
    .sort(
      (a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime(),
    )
    .slice(0, 5);
  const link = (q: Record<string, string>) =>
    `/audit-logs?${new URLSearchParams(q).toString()}`;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
      <ChainCheckCard last={s?.lastVerification} />

      <section aria-label="Summary">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/audit-logs"
            className="rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sevs-navy)]"
          >
            <StatCard
              label="Entries, last 14 days"
              value={n(s?.total)}
              hint="Every recorded action"
              icon={<ScrollText className="h-4 w-4" aria-hidden="true" />}
              iconTone="navy"
            />
          </Link>
          <Link
            href={link({ outcome: "FAILURE", from: ymd(dayStart(13)) })}
            className="rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sevs-navy)]"
          >
            <StatCard
              label="Failed or refused"
              value={n(s?.failures)}
              hint="Last 14 days"
              icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
              iconTone="red"
            />
          </Link>
          <Link
            href={link({
              action: "LOGIN_FAILED,LOGIN_BLOCKED,MFA_VERIFICATION_FAILED",
              from: ymd(today),
            })}
            className="rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sevs-navy)]"
          >
            <StatCard
              label="Failed sign-ins today"
              value={n(failedSignIns.data)}
              hint="Wrong passwords, codes or blocked"
              icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
              iconTone="amber"
            />
          </Link>
          <Link
            href="/ai-governance"
            className="rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sevs-navy)]"
          >
            <StatCard
              label="High-risk flags"
              value={n(insights.counts.HIGH)}
              hint="Governance checks not yet reviewed"
              icon={<ShieldAlert className="h-4 w-4" aria-hidden="true" />}
              iconTone="red"
            />
          </Link>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <section
          aria-labelledby="activity-heading"
          className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm lg:col-span-3"
        >
          <h2
            id="activity-heading"
            className="text-base font-bold text-[var(--sevs-navy)]"
          >
            Activity in the last 14 days
          </h2>
          <p className="mt-1 text-xs text-[var(--sevs-text-muted)]">
            Recorded actions per day. A rise in failures can mean password
            guessing or someone trying what they may not do.
          </p>
          {s ? (
            <AuditActivityChart days={s.days} />
          ) : (
            <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">
              Loading…
            </p>
          )}
        </section>

        <section
          aria-labelledby="sensitive-heading"
          className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm lg:col-span-2"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="sensitive-heading"
              className="text-base font-bold text-[var(--sevs-navy)]"
            >
              Sensitive changes, last 7 days
            </h2>
            <Link
              href={link({
                action: SENSITIVE_ACTIONS.join(","),
                from: ymd(week),
              })}
              className="text-sm font-bold text-[var(--sevs-navy)] hover:underline"
            >
              See all
              {sensitive.data
                ? ` (${n(sensitive.data.pagination.totalCount)})`
                : ""}
            </Link>
          </div>
          <p className="mt-1 text-xs text-[var(--sevs-text-muted)]">
            Approved requests, published results, role and settings changes,
            two-factor resets, downloads of this trail.
          </p>
          {sensitive.isLoading ? (
            <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">
              Loading…
            </p>
          ) : (sensitive.data?.logs ?? []).length === 0 ? (
            <p className="mt-3 text-sm text-[var(--sevs-text-body)]">
              None this week.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--sevs-border)]">
              {sensitive.data!.logs.map((l) => (
                <li key={l.id} className="py-2 text-sm">
                  <p className="font-semibold text-[var(--sevs-navy)]">
                    {actionLabel(l.action)}
                    {l.outcome === "FAILURE" && (
                      <span className="ml-1 text-xs font-bold text-red-800">
                        (failed)
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[var(--sevs-text-muted)]">
                    {formatDateTime(l.createdAt)} ·{" "}
                    {l.actor
                      ? `${l.actor.fullName} (${formatRoleLabel(l.actor.role)})`
                      : "System"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section
        aria-labelledby="elections-heading"
        className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="elections-heading"
            className="text-base font-bold text-[var(--sevs-navy)]"
          >
            Elections to check
          </h2>
          <Link
            href="/results"
            className="text-sm font-bold text-[var(--sevs-navy)] hover:underline"
          >
            All results
          </Link>
        </div>
        <p className="mt-1 text-xs text-[var(--sevs-text-muted)]">
          The most recent elections whose voting has closed: compare the results
          with everything recorded for them.
        </p>
        {elections.isLoading ? (
          <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">Loading…</p>
        ) : finished.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--sevs-text-body)]">
            No election has closed yet.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--sevs-border)]">
            {finished.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-[var(--sevs-navy)]">
                    {e.name}
                  </p>
                  <p className="text-xs text-[var(--sevs-text-muted)]">
                    {e.resultsPublishedAt
                      ? `Results published ${formatDateTime(e.resultsPublishedAt)}`
                      : `Voting closed ${formatDateTime(e.endDate)}, not yet published`}
                  </p>
                </div>
                <Link
                  href={`/results/${e.id}`}
                  className="rounded-lg border border-[var(--sevs-border)] px-3 py-1.5 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50"
                >
                  Results<span className="sr-only">: {e.name}</span>
                </Link>
                <Link
                  href={link({ electionId: e.id })}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--sevs-border)] px-3 py-1.5 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50"
                >
                  Audit trail<span className="sr-only">: {e.name}</span>{" "}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
