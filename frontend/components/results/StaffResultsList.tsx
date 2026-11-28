"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { Election } from "@/types/api";
import { useElectionList } from "@/hooks/useElections";
import { usePendingApprovals } from "@/hooks/useStaffElections";
import { useResultsFor } from "@/hooks/useResults";
import { formatDateTime } from "@/lib/electionStatus";
import { staffStage, STAFF_STAGE_DISPLAY } from "@/lib/staffElectionStatus";
import { getApiErrorMessage } from "@/services/api/errors";
import { Topbar } from "@/components/layout/Topbar";
import { ToneBadge } from "@/components/voter/ElectionStatusBadge";
import { EmptyState, ErrorPanel, LoadingCards } from "@/components/ui/LoadState";

// Results work for staff, grouped by what needs doing: closed elections
// first (count, publish, or waiting for approval), then voting now, then
// published.
export function StaffResultsList() {
  const elections = useElectionList();
  const pending = usePendingApprovals();
  const all = elections.data ?? [];
  const closed = all.filter((e) => e.status === "CLOSED");
  const voting = all.filter((e) => e.status === "ACTIVE");
  const published = all
    .filter((e) => e.resultsPublishedAt)
    .sort((a, b) => new Date(b.resultsPublishedAt!).getTime() - new Date(a.resultsPublishedAt!).getTime());
  const { byElection } = useResultsFor(closed.map((e) => e.id));

  function closedStatus(e: Election): string {
    if ((pending.data?.get(e.id) ?? []).some((r) => r.actionType === "RESULT_PUBLICATION")) return "Publication waiting for approval";
    const results = byElection.get(e.id);
    if (results === undefined) return "Checking…";
    if (results.length === 0) return "Votes not counted yet";
    if (results.some((r) => r.tiedForSeat)) return "Counted, with a tie · publication not requested";
    return "Counted · publication not requested";
  }

  const groups: { id: string; title: string; items: Election[]; describe: (e: Election) => string }[] = [
    { id: "closed", title: "Voting closed", items: closed, describe: closedStatus },
    { id: "voting", title: "Voting now", items: voting, describe: (e) => `Closes ${formatDateTime(e.endDate)}` },
    { id: "published", title: "Published", items: published, describe: (e) => `Published ${formatDateTime(e.resultsPublishedAt!)}` },
  ];

  return (
    <>
      <Topbar title="Results" subtitle="Close, count and publish" />
      <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-8">
        {elections.isLoading && <LoadingCards count={3} label="Loading elections…" />}
        {elections.isError && <ErrorPanel message={getApiErrorMessage(elections.error)} onRetry={() => elections.refetch()} />}
        {elections.isSuccess && closed.length + voting.length + published.length === 0 && (
          <EmptyState title="Nothing to show yet">Elections appear here once voting has opened.</EmptyState>
        )}

        {groups
          .filter((g) => g.items.length > 0)
          .map((g) => (
            <section key={g.id} aria-labelledby={`grp-${g.id}`}>
              <h2 id={`grp-${g.id}`} className="mb-2 text-sm font-bold uppercase tracking-wide text-[var(--sevs-text-muted)]">
                {g.title} <span className="font-normal">({g.items.length})</span>
              </h2>
              <ul className="space-y-2">
                {g.items.map((e) => (
                  <li key={e.id}>
                    <Link
                      href={`/results/${e.id}`}
                      className="flex items-center gap-3 rounded-2xl border border-[var(--sevs-border)] bg-white p-4 shadow-sm transition-colors hover:border-[var(--sevs-navy)]/30"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold text-[var(--sevs-navy)]">{e.name}</p>
                        <p className="mt-0.5 text-sm text-[var(--sevs-text-muted)]">{g.describe(e)}</p>
                      </div>
                      <ToneBadge {...STAFF_STAGE_DISPLAY[staffStage(e)]} />
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--sevs-text-muted)]" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>
    </>
  );
}