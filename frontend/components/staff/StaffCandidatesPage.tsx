"use client";

import { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Search } from "lucide-react";
import clsx from "clsx";
import type { CandidateStatus, Election, UserRole } from "@/types/api";
import { useElectionList } from "@/hooks/useElections";
import { useCandidates, usePositions } from "@/hooks/useCandidacy";
import { usePendingApplications } from "@/hooks/useOfficerOverview";
import { staffStage, STAFF_STAGE_DISPLAY } from "@/lib/staffElectionStatus";
import { getApiErrorMessage } from "@/services/api/errors";
import { Topbar } from "@/components/layout/Topbar";
import { ToneBadge } from "@/components/voter/ElectionStatusBadge";
import { EmptyState, ErrorPanel, LoadingCards } from "@/components/ui/LoadState";
import { PositionPanel } from "@/components/staff/PositionPanel";

// Officers review applications while the election is being prepared; after
// voting opens the list is kept for reference.
const CANDIDATE_EDITABLE = ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SCHEDULED"];
// Elections that can have candidates (applications start once approved).
const WITH_CANDIDATES = ["APPROVED", "SCHEDULED", "ACTIVE", "CLOSED", "RESULTS_PUBLISHED", "ARCHIVED"];

type Filter = "ALL" | CandidateStatus;
const FILTERS: { id: Filter; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "PENDING_REVIEW", label: "Awaiting review" },
  { id: "APPROVED", label: "Approved" },
  { id: "REJECTED", label: "Rejected" },
  { id: "WITHDRAWN", label: "Withdrawn" },
];

// Candidates across elections for staff: choose an election (the ones with
// applications waiting come first), filter by status or name, and review
// each application where it sits, under its position. Officers decide;
// administrators and auditors can look.
export function StaffCandidatesPage({ role }: { role: UserRole }) {
  const elections = useElectionList();
  const all = useMemo(() => (elections.data ?? []).filter((e) => WITH_CANDIDATES.includes(e.status) && !e.cancelledAt), [elections.data]);
  const pending = usePendingApplications(all);
  const waitingIn = new Map(pending.rows.map((r) => [r.election.id, r.waiting]));
  const ids = { election: useId(), search: useId() };
  const [electionId, setElectionId] = useState<string>("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  // Elections with applications waiting first, then the newest.
  const ordered = [...all].sort(
    (a, b) => (waitingIn.get(b.id) ?? 0) - (waitingIn.get(a.id) ?? 0) || new Date(b.startDate).getTime() - new Date(a.startDate).getTime()
  );

  // Pick an election once the list (and the waiting counts) have loaded.
  useEffect(() => {
    if (!electionId && !elections.isLoading && !pending.isLoading && ordered[0]) {
      setElectionId(ordered[0].id);
      if ((waitingIn.get(ordered[0].id) ?? 0) > 0) setFilter("PENDING_REVIEW");
    }
  }, [electionId, elections.isLoading, pending.isLoading, ordered, waitingIn]);

  const election: Election | undefined = all.find((e) => e.id === electionId);
  const candidates = useCandidates(electionId, !!electionId);
  const positions = usePositions(electionId, !!electionId);
  const officer = role === "ELECTION_OFFICER";
  const canManage = officer && !!election && CANDIDATE_EDITABLE.includes(election.status);

  const list = candidates.data ?? [];
  const counts = Object.fromEntries(FILTERS.map((f) => [f.id, f.id === "ALL" ? list.length : list.filter((c) => c.status === f.id).length])) as Record<Filter, number>;
  const q = query.trim().toLowerCase();
  const shown = list.filter((c) => (filter === "ALL" || c.status === filter) && (!q || c.displayName.toLowerCase().includes(q)));
  const sortedPositions = [...(positions.data ?? [])].sort((a, b) => a.order - b.order);

  return (
    <>
      <Topbar title="Candidates" subtitle={officer ? "Review member applications" : "Candidates in each election"} />
      <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-8">
        <div aria-live="polite">
          {notice && (
            <p className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {notice}
            </p>
          )}
        </div>

        {elections.isLoading && <LoadingCards count={2} label="Loading elections…" />}
        {elections.isError && <ErrorPanel message={getApiErrorMessage(elections.error)} onRetry={() => elections.refetch()} />}
        {elections.isSuccess && all.length === 0 && (
          <EmptyState title="No candidates yet">
            Members can apply as candidates once an administrator approves an election.
          </EmptyState>
        )}

        {all.length > 0 && (
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[16rem] flex-1">
              <label htmlFor={ids.election} className="mb-1 block text-xs font-bold text-[var(--sevs-navy)]">Election</label>
              <select
                id={ids.election}
                value={electionId}
                onChange={(e) => {
                  setElectionId(e.target.value);
                  setFilter("ALL");
                  setQuery("");
                  setNotice(null);
                }}
                className="w-full rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2.5 text-sm"
              >
                {ordered.map((e) => {
                  const w = waitingIn.get(e.id) ?? 0;
                  return (
                    <option key={e.id} value={e.id}>
                      {e.name} · {STAFF_STAGE_DISPLAY[staffStage(e)].label}
                      {w ? ` · ${w} to review` : ""}
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="min-w-[12rem]">
              <label htmlFor={ids.search} className="mb-1 block text-xs font-bold text-[var(--sevs-navy)]">Find a candidate</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sevs-text-muted)]" aria-hidden="true" />
                <input
                  id={ids.search}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Name"
                  className="w-full rounded-lg border border-[var(--sevs-border)] bg-white py-2.5 pl-9 pr-3 text-sm focus:border-[var(--sevs-navy)] focus:outline-none focus:ring-2 focus:ring-[var(--sevs-navy)]/20"
                />
              </div>
            </div>
          </div>
        )}

        {election && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--sevs-border)] bg-white px-4 py-3 shadow-sm">
              <div className="min-w-0">
                <p className="truncate font-bold text-[var(--sevs-navy)]">{election.name}</p>
                <p className="text-xs text-[var(--sevs-text-muted)]">
                  {canManage
                    ? "Approve or reject each application. Voting can open once every position has an approved candidate."
                    : officer
                      ? "Voting has started, so candidates can no longer be changed."
                      : "Only election officers review applications."}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <ToneBadge {...STAFF_STAGE_DISPLAY[staffStage(election)]} />
                <Link href={`/elections/${election.id}`} className="text-sm font-bold text-[var(--sevs-navy)] hover:underline">
                  Open election
                </Link>
              </div>
            </div>

            {/* Status filter: buttons that say how many are in each */}
            <div role="group" aria-label="Show candidates" className="flex flex-wrap gap-2">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  aria-pressed={filter === f.id}
                  className={clsx(
                    "rounded-full border px-3 py-1.5 text-sm font-semibold",
                    filter === f.id
                      ? "border-[var(--sevs-navy)] bg-[var(--sevs-navy)] text-white"
                      : "border-[var(--sevs-border)] bg-white text-[var(--sevs-navy)] hover:bg-gray-50"
                  )}
                >
                  {f.label} <span className={filter === f.id ? "text-white/80" : "text-[var(--sevs-text-muted)]"}>({candidates.isLoading ? "…" : counts[f.id]})</span>
                </button>
              ))}
            </div>

            {(candidates.isLoading || positions.isLoading) && <LoadingCards count={2} label="Loading candidates…" />}
            {candidates.isError && <ErrorPanel message={getApiErrorMessage(candidates.error)} onRetry={() => candidates.refetch()} />}

            {candidates.isSuccess && positions.isSuccess && (
              shown.length === 0 ? (
                <p className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 text-sm text-[var(--sevs-text-body)]">
                  {list.length === 0
                    ? "No one has applied in this election yet."
                    : filter === "PENDING_REVIEW" && !q
                      ? "No applications are waiting for review in this election."
                      : "No candidates match."}
                </p>
              ) : (
                <div className="space-y-4">
                  {sortedPositions
                    .map((p) => ({ p, cs: shown.filter((c) => c.positionId === p.id) }))
                    .filter(({ cs }) => cs.length > 0)
                    .map(({ p, cs }) => (
                      <PositionPanel
                        key={p.id}
                        electionId={election.id}
                        position={p}
                        candidates={cs}
                        canEditPositions={false}
                        canManageCandidates={canManage}
                        applicationsOpen={election.status === "APPROVED" || election.status === "SCHEDULED"}
                        onDone={setNotice}
                      />
                    ))}
                </div>
              )
            )}
          </>
        )}
      </div>
    </>
  );
}