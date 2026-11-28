"use client";

import Link from "next/link";
import { Printer } from "lucide-react";
import { useElection } from "@/hooks/useElections";
import { usePositions } from "@/hooks/useCandidacy";
import { useResults, useTurnout } from "@/hooks/useResults";
import { formatDateTime } from "@/lib/electionStatus";
import { getApiErrorMessage, getApiStatus } from "@/services/api/errors";
import { Topbar } from "@/components/layout/Topbar";
import { PositionResults } from "@/components/results/PositionResults";
import { ErrorPanel, LoadingCards } from "@/components/ui/LoadState";

// The official results of one election, for members. Shown only after
// publication. Each position lists every candidate with votes and share;
// winners say "Elected" and a tie for the last seat says "Tied", in words and
// with an icon, not by colour alone.
export function MemberResultsDetail({ electionId }: { electionId: string }) {
  const election = useElection(electionId);
  const positions = usePositions(electionId);
  const results = useResults(electionId);
  const turnout = useTurnout(electionId, results.isSuccess);

  if (election.isLoading || results.isLoading || positions.isLoading) {
    return (
      <>
        <Topbar title="Results" subtitle="Loading…" />
        <div className="p-4 sm:p-8"><LoadingCards count={2} label="Loading results…" /></div>
      </>
    );
  }

  const notPublished = getApiStatus(results.error) === 403;
  const error = election.error ?? results.error;
  if (error || !election.data || !results.data) {
    return (
      <>
        <Topbar title="Results" subtitle="" />
        <div className="mx-auto max-w-4xl p-4 sm:p-8">
          <ErrorPanel
            message={
              notPublished
                ? "Results for this election have not been published yet. You'll get a notification when they are."
                : getApiErrorMessage(error, "These results could not be found.")
            }
            backHref="/results"
            backLabel="Back to results"
          />
        </div>
      </>
    );
  }

  const e = election.data;
  const t = turnout.data;

  return (
    <>
      <Topbar title="Results" subtitle={e.name} />
      <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-8">
        <section className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="break-words text-xl font-bold text-[var(--sevs-navy)]">{e.name}</h2>
              <p className="mt-1 text-sm text-[var(--sevs-text-muted)]">
                Official results · published {e.resultsPublishedAt ? formatDateTime(e.resultsPublishedAt) : ""}
              </p>
            </div>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 rounded-lg border border-[var(--sevs-border)] px-3 py-2 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50 print:hidden"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print or save as PDF
            </button>
          </div>

          {t && (
            <div className="mt-5">
              <p className="text-sm text-[var(--sevs-text-body)]">
                <span className="text-2xl font-extrabold text-[var(--sevs-navy)]">{t.votesCast.toLocaleString("en-KE")}</span>{" "}
                {t.eligibleVoters !== null ? (
                  <>
                    of {t.eligibleVoters.toLocaleString("en-KE")} eligible members voted
                    {t.turnoutPercent !== null && <> · <strong>{t.turnoutPercent}% turnout</strong></>}
                  </>
                ) : (
                  "members voted"
                )}
              </p>
              {t.turnoutPercent !== null && (
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
                  <div className="h-full rounded-full bg-[var(--sevs-navy)]" style={{ width: `${Math.min(t.turnoutPercent, 100)}%` }} />
                </div>
              )}
            </div>
          )}
        </section>

        <PositionResults results={results.data} positions={positions.data ?? []} />

        <p className="text-xs text-[var(--sevs-text-muted)] print:hidden">
          Results were approved by more than one SACCO official before publication, and every step is recorded in a
          tamper-evident audit log. <Link href="/results" className="font-bold text-[var(--sevs-navy)] hover:underline">All results</Link>
        </p>
      </div>
    </>
  );
}