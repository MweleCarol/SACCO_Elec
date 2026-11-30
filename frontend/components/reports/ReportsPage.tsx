"use client";

import { useEffect, useId, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckSquare,
  Printer,
  TrendingUp,
  Users2,
  Vote,
} from "lucide-react";
import type { ApprovalRequest, Election, Result } from "@/types/api";
import { useAuth } from "@/contexts/AuthContext";
import { useElectionList } from "@/hooks/useElections";
import { useCandidates, usePositions } from "@/hooks/useCandidacy";
import { useResults, useTurnout } from "@/hooks/useResults";
import {
  HISTORY_LIMIT,
  useElectionApprovals,
  useElectionHistory,
} from "@/hooks/useReport";
import { staffStage, STAFF_STAGE_DISPLAY } from "@/lib/staffElectionStatus";
import { formatDateTime } from "@/lib/electionStatus";
import { formatRoleLabel } from "@/lib/format";
import { actionLabel } from "@/lib/auditActions";
import { getApiErrorMessage } from "@/services/api/errors";
import { Topbar } from "@/components/layout/Topbar";
import { StatCard } from "@/components/dashboard/StatCard";
import { ToneBadge } from "@/components/voter/ElectionStatusBadge";
import {
  EmptyState,
  ErrorPanel,
  LoadingCards,
} from "@/components/ui/LoadState";
import { ACTION_LABEL } from "@/components/approvals/ApprovalRequestCard";
import {
  CandidatesByPositionChart,
  type PositionCounts,
} from "@/components/reports/CandidatesByPositionChart";

const STAFF = ["ELECTION_OFFICER", "ELECTION_ADMINISTRATOR", "AUDITOR"];
const n = (x: number) => x.toLocaleString("en-KE");
const STATUS_WORD: Record<ApprovalRequest["status"], string> = {
  PENDING: "Waiting",
  APPROVED: "Approved",
  EXECUTED: "Approved and carried out",
  REJECTED: "Rejected",
  EXPIRED: "Expired",
};
const seatsHint = (rows: { seats: number }[]) => {
  const t = rows.reduce((s, r) => s + r.seats, 0);
  return `${n(t)} seat${t === 1 ? "" : "s"}`;
};
const card =
  "break-inside-avoid rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm sm:p-6 print:shadow-none";

// One report per election, on one page so it prints (or saves as PDF) whole:
// summary, candidates per position, results once published, the approvals
// behind each decision, and (auditors and administrators) the recorded
// history. Vote choices are never part of it. The chosen election is kept
// in the address (?election=…), so a report can be linked to.
export function ReportsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selectId = useId();
  const elections = useElectionList();

  // Newest first; drafts have nothing to report yet but are still listed.
  const list = useMemo(
    () =>
      [...(elections.data ?? [])].sort(
        (a, b) =>
          new Date(b.startDate).getTime() - new Date(a.startDate).getTime(),
      ),
    [elections.data],
  );
  const asked = params.get("election");
  const election = list.find((e) => e.id === asked) ?? list[0];

  // Put the default choice in the address too, so a printed or shared link names it.
  useEffect(() => {
    if (election && asked !== election.id)
      router.replace(`${pathname}?election=${election.id}`, { scroll: false });
  }, [election, asked, pathname, router]);

  if (!user) return null;
  if (!STAFF.includes(user.role)) {
    return (
      <>
        <Topbar title="Reports" subtitle="" />
        <div className="p-4 sm:p-8">
          <ErrorPanel
            message="Reports are for election staff and auditors."
            backHref="/dashboard"
            backLabel="Back to dashboard"
          />
        </div>
      </>
    );
  }

  return (
    <>
      <Topbar
        title="Reports"
        subtitle="One election at a time, ready to print or save as PDF"
      />
      <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-8 print:max-w-none print:p-0">
        {elections.isLoading && (
          <LoadingCards count={2} label="Loading elections…" />
        )}
        {elections.isError && (
          <ErrorPanel
            message={getApiErrorMessage(elections.error)}
            onRetry={() => elections.refetch()}
          />
        )}
        {elections.data && list.length === 0 && (
          <EmptyState title="No elections yet">
            Reports appear here once an election has been created.
          </EmptyState>
        )}

        {election && (
          <>
            <div className="flex flex-wrap items-end gap-3 print:hidden">
              <div className="min-w-[16rem] flex-1">
                <label
                  htmlFor={selectId}
                  className="mb-1 block text-xs font-bold text-[var(--sevs-navy)]"
                >
                  Election
                </label>
                <select
                  id={selectId}
                  value={election.id}
                  onChange={(e) =>
                    router.replace(`${pathname}?election=${e.target.value}`, {
                      scroll: false,
                    })
                  }
                  className="w-full rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2 text-sm"
                >
                  {list.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({STAFF_STAGE_DISPLAY[staffStage(e)].label})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--sevs-navy)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--sevs-navy-hover)]"
              >
                <Printer className="h-4 w-4" aria-hidden="true" /> Print or save
                as PDF
              </button>
            </div>
            <ElectionReport key={election.id} election={election} />
          </>
        )}
      </div>
    </>
  );
}

function ElectionReport({ election: e }: { election: Election }) {
  const { user } = useAuth();
  const canReadTrail =
    user?.role === "AUDITOR" || user?.role === "ELECTION_ADMINISTRATOR";
  const stage = STAFF_STAGE_DISPLAY[staffStage(e)];
  const hasCandidates = e.status !== "DRAFT" && e.status !== "PENDING_APPROVAL";
  const votingStarted = !!e.activatedAt;

  const positions = usePositions(e.id);
  const candidates = useCandidates(e.id, hasCandidates);
  const turnout = useTurnout(e.id, votingStarted, e.status === "ACTIVE");
  const published = !!e.resultsPublishedAt;
  const results = useResults(e.id, published);
  const approvals = useElectionApprovals(e.id);
  const history = useElectionHistory(e.id, canReadTrail);

  const rows: PositionCounts[] = useMemo(() => {
    const cs = candidates.data ?? [];
    return [...(positions.data ?? [])]
      .sort((a, b) => a.order - b.order)
      .map((p) => {
        const mine = cs.filter((c) => c.positionId === p.id);
        return {
          name: p.name,
          seats: p.seats,
          approved: mine.filter((c) => c.status === "APPROVED").length,
          pending: mine.filter((c) => c.status === "PENDING_REVIEW").length,
          notStanding: mine.filter(
            (c) => c.status === "REJECTED" || c.status === "WITHDRAWN",
          ).length,
        };
      });
  }, [positions.data, candidates.data]);
  const approvedTotal = rows.reduce((s, r) => s + r.approved, 0);
  const applications = candidates.data?.length ?? 0;
  const t = turnout.data;

  const dates: [string, string | null][] = [
    ["Voting opens", e.startDate],
    ["Voting closes", e.endDate],
    ["Created", e.createdAt],
    ["Approved by an administrator", e.approvedAt],
    ["Voting opened", e.activatedAt],
    ["Voting closed", e.closedAt],
    ["Results published", e.resultsPublishedAt],
    ["Cancelled", e.cancelledAt],
  ];

  return (
    <article
      aria-labelledby="report-title"
      className="space-y-5"
      id="print-report"
    >
      {/* Title block */}
      <div className={card}>
        <p className="text-xs font-bold uppercase tracking-wide text-[var(--sevs-text-muted)]">
          SEVS election report
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h2
            id="report-title"
            className="text-xl font-bold text-[var(--sevs-navy)]"
          >
            {e.name}
          </h2>
          <ToneBadge label={stage.label} tone={stage.tone} />
        </div>
        {e.description && (
          <p className="mt-2 text-sm text-[var(--sevs-text-body)]">
            {e.description}
          </p>
        )}
        {e.cancellationReason && (
          <p className="mt-2 text-sm text-red-900">
            <strong>Reason for cancelling:</strong> {e.cancellationReason}
          </p>
        )}
        <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {dates
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div
                key={k}
                className="flex justify-between gap-3 border-b border-[var(--sevs-border)] pb-1"
              >
                <dt className="text-[var(--sevs-text-muted)]">{k}</dt>
                <dd className="text-right font-medium text-[var(--sevs-text-body)]">
                  {formatDateTime(v!)}
                </dd>
              </div>
            ))}
          <div className="flex justify-between gap-3 border-b border-[var(--sevs-border)] pb-1">
            <dt className="text-[var(--sevs-text-muted)]">
              Approvals needed for each decision
            </dt>
            <dd className="text-right font-medium text-[var(--sevs-text-body)]">
              {e.requiredApprovals}
            </dd>
          </div>
        </dl>
      </div>

      {/* Numbers */}
      <section
        aria-label="Summary"
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
      >
        <StatCard
          label="Positions"
          value={positions.data ? n(positions.data.length) : "…"}
          hint={positions.data ? seatsHint(rows) : undefined}
          icon={<Vote className="h-4 w-4" aria-hidden="true" />}
          iconTone="navy"
        />
        <StatCard
          label="Approved candidates"
          value={
            hasCandidates ? (candidates.data ? n(approvedTotal) : "…") : "—"
          }
          hint={
            hasCandidates
              ? `of ${n(applications)} applications`
              : "Applications open after approval"
          }
          icon={<Users2 className="h-4 w-4" aria-hidden="true" />}
          iconTone="navy"
        />
        <StatCard
          label="Members who voted"
          value={votingStarted ? (t ? n(t.votesCast) : "…") : "—"}
          hint={
            votingStarted
              ? t?.eligibleVoters
                ? `of ${n(t.eligibleVoters)} eligible`
                : "Eligible count not recorded"
              : "Voting has not opened"
          }
          icon={<CheckSquare className="h-4 w-4" aria-hidden="true" />}
          iconTone="navy"
        />
        <StatCard
          label="Turnout"
          value={t?.turnoutPercent != null ? `${t.turnoutPercent}%` : "—"}
          hint={
            t?.isLive
              ? "Live, voting is open"
              : votingStarted
                ? "Final"
                : undefined
          }
          icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />}
          iconTone="navy"
        />
      </section>

      {/* Candidates per position */}
      <section aria-labelledby="cand-heading" className={card}>
        <h3
          id="cand-heading"
          className="text-base font-bold text-[var(--sevs-navy)]"
        >
          Candidates per position
        </h3>
        {positions.isLoading || (hasCandidates && candidates.isLoading) ? (
          <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">Loading…</p>
        ) : positions.isError || candidates.isError ? (
          <p role="alert" className="mt-2 text-sm text-red-800">
            {getApiErrorMessage(positions.error ?? candidates.error)}
          </p>
        ) : rows.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--sevs-text-body)]">
            No positions have been added.
          </p>
        ) : (
          <>
            {hasCandidates && applications > 0 && (
              <div className="mt-3">
                <CandidatesByPositionChart rows={rows} />
              </div>
            )}
            <div
              tabIndex={0}
              role="region"
              aria-label="Candidates per position table"
              className="mt-3 overflow-x-auto rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sevs-navy)]/30"
            >
              <table className="w-full min-w-[36rem] text-left text-sm">
                <caption className="sr-only">Candidates per position</caption>
                <thead className="text-xs uppercase tracking-wide text-[var(--sevs-text-muted)]">
                  <tr>
                    <th scope="col" className="py-2 pr-3">
                      Position
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Seats
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Approved
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Awaiting review
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Rejected or withdrawn
                    </th>
                    <th scope="col" className="py-2">
                      Note
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sevs-border)]">
                  {rows.map((r) => {
                    const note = !hasCandidates
                      ? ""
                      : r.approved === 0
                        ? "No approved candidate"
                        : r.approved < r.seats
                          ? "Fewer candidates than seats"
                          : r.approved === r.seats
                            ? "Uncontested"
                            : "";
                    return (
                      <tr key={r.name}>
                        <th
                          scope="row"
                          className="py-2 pr-3 font-semibold text-[var(--sevs-navy)]"
                        >
                          {r.name}
                        </th>
                        <td className="py-2 pr-3 text-right">{r.seats}</td>
                        <td className="py-2 pr-3 text-right font-semibold">
                          {hasCandidates ? r.approved : "—"}
                        </td>
                        <td className="py-2 pr-3 text-right">
                          {hasCandidates ? r.pending : "—"}
                        </td>
                        <td className="py-2 pr-3 text-right">
                          {hasCandidates ? r.notStanding : "—"}
                        </td>
                        <td className="py-2 text-[var(--sevs-text-body)]">
                          {note && (
                            <span className="inline-flex items-center gap-1">
                              {note !== "Uncontested" && (
                                <AlertTriangle
                                  className="h-4 w-4 text-amber-700"
                                  aria-hidden="true"
                                />
                              )}
                              {note}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Results */}
      <section aria-labelledby="results-heading" className={card}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3
            id="results-heading"
            className="text-base font-bold text-[var(--sevs-navy)]"
          >
            Results
          </h3>
          {published && (
            <Link
              href={`/results/${e.id}`}
              className="inline-flex items-center gap-1 text-sm font-bold text-[var(--sevs-navy)] hover:underline print:hidden"
            >
              Full results <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
        {!published ? (
          <p className="mt-2 text-sm text-[var(--sevs-text-body)]">
            {e.cancelledAt
              ? "The election was cancelled, so there are no results."
              : "Not published yet. Counts are added to this report only once publication has been approved."}
          </p>
        ) : results.isLoading ? (
          <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">Loading…</p>
        ) : results.isError ? (
          <p role="alert" className="mt-2 text-sm text-red-800">
            {getApiErrorMessage(results.error)}
          </p>
        ) : (
          <ResultsTable results={results.data ?? []} />
        )}
      </section>

      {/* Approvals */}
      <section aria-labelledby="approvals-heading" className={card}>
        <h3
          id="approvals-heading"
          className="text-base font-bold text-[var(--sevs-navy)]"
        >
          Approvals
        </h3>
        <p className="mt-1 text-xs text-[var(--sevs-text-muted)]">
          Decisions that needed sign-off from other staff before they took
          effect.
        </p>
        {approvals.isLoading ? (
          <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">Loading…</p>
        ) : approvals.isError ? (
          <p role="alert" className="mt-2 text-sm text-red-800">
            {getApiErrorMessage(approvals.error)}
          </p>
        ) : (approvals.data ?? []).length === 0 ? (
          <p className="mt-3 text-sm text-[var(--sevs-text-body)]">
            No approval requests for this election.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--sevs-border)]">
            {[...approvals.data!].reverse().map((r) => (
              <li key={r.id} className="break-inside-avoid py-3 text-sm">
                <p className="font-semibold text-[var(--sevs-navy)]">
                  {ACTION_LABEL[r.actionType] ?? actionLabel(r.actionType)}:{" "}
                  {STATUS_WORD[r.status]}
                </p>
                <p className="text-xs text-[var(--sevs-text-muted)]">
                  Asked {formatDateTime(r.createdAt)}
                  {r.requestedBy
                    ? ` by ${r.requestedBy.fullName} (${formatRoleLabel(r.requestedBy.role)})`
                    : ""}
                  {" · "}
                  {r.approveCount} of {r.requiredApprovals} approval
                  {r.requiredApprovals === 1 ? "" : "s"}
                  {r.rejectCount > 0
                    ? `, ${r.rejectCount} rejection${r.rejectCount === 1 ? "" : "s"}`
                    : ""}
                  {r.decidedAt
                    ? ` · decided ${formatDateTime(r.decidedAt)}`
                    : ""}
                </p>
                {(r.decisions ?? []).length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs text-[var(--sevs-text-body)]">
                    {r.decisions!.map((d) => (
                      <li key={d.approverId}>
                        {d.decision === "APPROVE" ? "Approved" : "Rejected"} by{" "}
                        {d.approverName} ({formatRoleLabel(d.approverRole)}),{" "}
                        {formatDateTime(d.decidedAt)}
                        {d.comment ? `: “${d.comment}”` : ""}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Recorded history (auditors and administrators) */}
      {canReadTrail && (
        <section aria-labelledby="history-heading" className={card}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3
              id="history-heading"
              className="text-base font-bold text-[var(--sevs-navy)]"
            >
              Recorded history
            </h3>
            <Link
              href={`/audit-logs?electionId=${e.id}`}
              className="inline-flex items-center gap-1 text-sm font-bold text-[var(--sevs-navy)] hover:underline print:hidden"
            >
              Full audit trail{" "}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <p className="mt-1 text-xs text-[var(--sevs-text-muted)]">
            From the tamper-evident audit trail, oldest first. Individual votes
            and sign-ins are left out; the full trail has them.
          </p>
          {history.isLoading ? (
            <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">
              Loading…
            </p>
          ) : history.isError ? (
            <p role="alert" className="mt-2 text-sm text-red-800">
              {getApiErrorMessage(history.error)}
            </p>
          ) : (history.data?.logs ?? []).length === 0 ? (
            <p className="mt-3 text-sm text-[var(--sevs-text-body)]">
              Nothing recorded yet.
            </p>
          ) : (
            <>
              {history.data!.pagination.totalCount > HISTORY_LIMIT && (
                <p className="mt-2 text-xs text-[var(--sevs-text-body)]">
                  Showing the latest {n(HISTORY_LIMIT)} of{" "}
                  {n(history.data!.pagination.totalCount)} entries.
                </p>
              )}
              <ol className="mt-3 space-y-3 border-l-2 border-[var(--sevs-border)] pl-4">
                {[...history.data!.logs].reverse().map((l) => (
                  <li key={l.id} className="relative break-inside-avoid">
                    <span
                      className={`absolute -left-[23px] top-1.5 h-2.5 w-2.5 rounded-full ${l.outcome === "FAILURE" ? "bg-red-700" : "bg-[var(--sevs-navy)]"}`}
                      aria-hidden="true"
                    />
                    <p className="text-sm font-medium text-[var(--sevs-navy)]">
                      {actionLabel(l.action)}
                      {l.outcome === "FAILURE" && (
                        <span className="ml-1 text-xs font-bold text-red-800">
                          (failed or refused)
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
              </ol>
            </>
          )}
        </section>
      )}

      <p className="text-xs text-[var(--sevs-text-muted)]">
        Prepared by {user?.fullName} ({user ? formatRoleLabel(user.role) : ""})
        on {formatDateTime(new Date().toISOString())}. How each member voted is
        secret and is never part of a report.
      </p>
    </article>
  );
}

function ResultsTable({ results }: { results: Result[] }) {
  const byPosition = new Map<string, typeof results>();
  for (const r of results)
    byPosition.set(r.positionName, [
      ...(byPosition.get(r.positionName) ?? []),
      r,
    ]);
  if (byPosition.size === 0)
    return (
      <p className="mt-2 text-sm text-[var(--sevs-text-body)]">
        No results recorded.
      </p>
    );
  return (
    <div className="mt-3 space-y-4">
      {[...byPosition.entries()].map(([position, rs]) => {
        const total = rs.reduce((s, r) => s + r.voteCount, 0);
        const sorted = [...rs].sort((a, b) => b.voteCount - a.voteCount);
        return (
          <div key={position} className="break-inside-avoid">
            <table className="w-full text-left text-sm">
              <caption className="mb-1 text-left text-sm font-bold text-[var(--sevs-navy)]">
                {position}{" "}
                <span className="font-normal text-[var(--sevs-text-muted)]">
                  ({rs[0].seats} seat{rs[0].seats === 1 ? "" : "s"}, {n(total)}{" "}
                  votes)
                </span>
              </caption>
              <thead className="text-xs uppercase tracking-wide text-[var(--sevs-text-muted)]">
                <tr>
                  <th scope="col" className="py-1 pr-3">
                    Candidate
                  </th>
                  <th scope="col" className="py-1 pr-3 text-right">
                    Votes
                  </th>
                  <th scope="col" className="py-1 pr-3 text-right">
                    Share
                  </th>
                  <th scope="col" className="py-1">
                    Outcome
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sevs-border)]">
                {sorted.map((r) => (
                  <tr key={r.id}>
                    <th
                      scope="row"
                      className="py-1.5 pr-3 font-medium text-[var(--sevs-text-body)]"
                    >
                      {r.candidateName}
                    </th>
                    <td className="py-1.5 pr-3 text-right">{n(r.voteCount)}</td>
                    <td className="py-1.5 pr-3 text-right">
                      {total
                        ? `${((r.voteCount / total) * 100).toFixed(1)}%`
                        : "—"}
                    </td>
                    <td className="py-1.5">
                      {r.isWinner ? (
                        <strong className="text-green-900">Elected</strong>
                      ) : r.tiedForSeat ? (
                        <strong className="text-amber-900">
                          Tied for a seat
                        </strong>
                      ) : (
                        ""
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
