"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, Printer, Radio, Scale } from "lucide-react";
import clsx from "clsx";
import type { Election, Result, UserRole } from "@/types/api";
import { useElection } from "@/hooks/useElections";
import { usePositions } from "@/hooks/useCandidacy";
import { usePendingApprovals } from "@/hooks/useStaffElections";
import { useResults, useResultsActions, useTurnout } from "@/hooks/useResults";
import { formatDateTime } from "@/lib/electionStatus";
import { staffStage, STAFF_STAGE_DISPLAY } from "@/lib/staffElectionStatus";
import { getApiErrorMessage, getApiFieldErrors } from "@/services/api/errors";
import { Topbar } from "@/components/layout/Topbar";
import { ToneBadge } from "@/components/voter/ElectionStatusBadge";
import { ErrorPanel, LoadingCards } from "@/components/ui/LoadState";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ReasonDialog } from "@/components/ui/ReasonDialog";
import { PositionResults } from "@/components/results/PositionResults";
import { ApprovalRequestCard } from "@/components/approvals/ApprovalRequestCard";

type Step = "voting" | "closed" | "counted" | "published";
const STEPS: { id: Step; label: string }[] = [
  { id: "voting", label: "Voting" },
  { id: "closed", label: "Voting closed" },
  { id: "counted", label: "Votes counted" },
  { id: "published", label: "Results published" },
];

function currentStep(e: Election, hasResults: boolean): number {
  if (e.resultsPublishedAt) return 4; // all done
  if (e.status === "CLOSED") return hasResults ? 2 : 1;
  return 0;
}

// After voting, for staff: live turnout while voting is open, then close,
// count, and ask for publication (which needs approval from other staff).
// Vote counts are never shown while voting is open: the tally only runs
// after closing. Administrators and auditors see the same page; only officers
// get the buttons, and approvers decide on the publication request here or on
// the Approvals page.
export function StaffResultsDetail({ electionId, role, userId }: { electionId: string; role: UserRole; userId: string }) {
  const election = useElection(electionId);
  const positions = usePositions(electionId);
  const e = election.data;
  const live = e?.status === "ACTIVE";
  const turnout = useTurnout(electionId, !!e && e.status !== "DRAFT", live);
  const hasCount = !!e && ["CLOSED", "RESULTS_PUBLISHED", "ARCHIVED"].includes(e.status);
  const results = useResults(electionId, hasCount);
  const pending = usePendingApprovals();
  const actions = useResultsActions(electionId);
  const [dialog, setDialog] = useState<"close" | "closeEarly" | "publish" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (election.isLoading || positions.isLoading) {
    return (
      <>
        <Topbar title="Results" subtitle="Loading…" />
        <div className="p-4 sm:p-8"><LoadingCards count={2} label="Loading results…" /></div>
      </>
    );
  }
  if (election.isError || !e) {
    return (
      <>
        <Topbar title="Results" subtitle="" />
        <div className="p-4 sm:p-8">
          <ErrorPanel message={getApiErrorMessage(election.error, "This election could not be found.")} backHref="/results" backLabel="Back to results" />
        </div>
      </>
    );
  }

  const officer = role === "ELECTION_OFFICER";
  const rows: Result[] = results.data ?? [];
  const hasResults = rows.length > 0;
  const publishRequest = (pending.data?.get(e.id) ?? []).find((r) => r.actionType === "RESULT_PUBLICATION");
  const step = currentStep(e, hasResults);
  const tiedPositions = [...new Set(rows.filter((r) => r.tiedForSeat).map((r) => r.positionName))];
  const stage = staffStage(e);
  const beforeEnd = new Date() < new Date(e.endDate);
  const t = turnout.data;

  async function run(fn: () => Promise<unknown>, message: string) {
    try {
      await fn();
      setDialog(null);
      setNotice(message);
    } catch {
      // shown in the dialog or below
    }
  }

  const errorOf = (m: { isError: boolean; error: unknown }) =>
    m.isError ? getApiFieldErrors(m.error)[0]?.message ?? getApiErrorMessage(m.error) : null;
  const tallyError = errorOf(actions.tally);

  return (
    <>
      <Topbar title="Results" subtitle={e.name} />
      <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-8">
        <Link href="/results" className="text-sm font-bold text-[var(--sevs-navy)] hover:underline print:hidden">
          ← All results
        </Link>

        <div aria-live="polite">
          {notice && (
            <p className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {notice}
            </p>
          )}
        </div>

        {/* Where this election is */}
        <section aria-labelledby="res-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="res-heading" className="break-words text-xl font-bold text-[var(--sevs-navy)]">
                <Link href={`/elections/${e.id}`} className="hover:underline">{e.name}</Link>
              </h2>
              <p className="mt-1 text-sm text-[var(--sevs-text-muted)]">
                Voting {formatDateTime(e.startDate)} – {formatDateTime(e.endDate)}
              </p>
            </div>
            <ToneBadge {...STAFF_STAGE_DISPLAY[stage]} />
          </div>

          <ol className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Progress">
            {STEPS.map((s, i) => {
              const done = i < step;
              const now = i === step;
              return (
                <li
                  key={s.id}
                  aria-current={now ? "step" : undefined}
                  className={clsx(
                    "flex items-center gap-2 rounded-lg border px-3 py-2 text-sm",
                    done && "border-green-200 bg-green-50 text-green-900",
                    now && "border-[var(--sevs-navy)] bg-[var(--sevs-navy)]/5 font-bold text-[var(--sevs-navy)]",
                    !done && !now && "border-[var(--sevs-border)] text-[var(--sevs-text-muted)]"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={clsx(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                      done ? "bg-green-600 text-white" : now ? "bg-[var(--sevs-navy)] text-white" : "bg-gray-200 text-gray-600"
                    )}
                  >
                    {done ? <Check className="h-3 w-3" /> : i + 1}
                  </span>
                  {s.label}
                  <span className="sr-only">{done ? " (done)" : now ? " (current step)" : ""}</span>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Turnout */}
        {t && (
          <section aria-labelledby="turnout-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="turnout-heading" className="text-lg font-bold text-[var(--sevs-navy)]">Turnout</h2>
              {t.isLive && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-2.5 py-1 text-xs font-bold text-green-800 ring-1 ring-inset ring-green-600/20">
                  <Radio className="h-3.5 w-3.5 motion-safe:animate-pulse" aria-hidden="true" />
                  Live · updates every 30 seconds
                </span>
              )}
            </div>
            <p className="mt-3 text-sm text-[var(--sevs-text-body)]">
              <span className="text-3xl font-extrabold text-[var(--sevs-navy)]">{t.votesCast.toLocaleString("en-KE")}</span>{" "}
              {t.eligibleVoters !== null ? <>of {t.eligibleVoters.toLocaleString("en-KE")} eligible members have voted</> : "members have voted"}
              {t.turnoutPercent !== null && <> · <strong>{t.turnoutPercent}%</strong></>}
            </p>
            {t.turnoutPercent !== null && (
              <div
                role="progressbar"
                aria-label="Turnout"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={t.turnoutPercent}
                className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-gray-100"
              >
                <div className="h-full rounded-full bg-[var(--sevs-navy)]" style={{ width: `${Math.min(t.turnoutPercent, 100)}%` }} />
              </div>
            )}
            <p className="mt-2 text-xs text-[var(--sevs-text-muted)]">
              {t.isLive
                ? `Last updated ${new Date(turnout.dataUpdatedAt).toLocaleTimeString("en-KE")}. Members do not see turnout until results are published. How people voted is never shown while voting is open.`
                : t.eligibleVoters !== null
                  ? "Eligible members counted when voting closed."
                  : null}
            </p>
          </section>
        )}

        {/* The next step */}
        <section aria-labelledby="next-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm print:hidden">
          <h2 id="next-heading" className="text-lg font-bold text-[var(--sevs-navy)]">Next step</h2>

          {e.status === "ACTIVE" && (
            <>
              <p className="mt-1 text-sm text-[var(--sevs-text-body)]">
                {beforeEnd
                  ? `Voting closes automatically at ${formatDateTime(e.endDate)}. Votes are counted after it closes.`
                  : "The voting time has ended. It closes automatically within a minute, or close it now."}
              </p>
              {officer && (
                <button
                  onClick={() => setDialog(beforeEnd ? "closeEarly" : "close")}
                  className={clsx(
                    "mt-3 rounded-lg px-4 py-2 text-sm font-bold",
                    beforeEnd
                      ? "border border-red-300 text-red-700 hover:bg-red-50"
                      : "bg-[var(--sevs-navy)] text-white hover:bg-[var(--sevs-navy-hover)]"
                  )}
                >
                  {beforeEnd ? "Close voting early" : "Close voting now"}
                </button>
              )}
            </>
          )}

          {e.status === "CLOSED" && !hasResults && (
            <>
              <p className="mt-1 text-sm text-[var(--sevs-text-body)]">
                {officer ? "Voting has closed. Count the votes to see the results." : "Voting has closed. An election officer counts the votes next."}
              </p>
              {officer && (
                <button
                  onClick={() => run(() => actions.tally.mutateAsync(), "Votes counted. Check the results below, then request publication.")}
                  disabled={actions.tally.isPending}
                  className="mt-3 rounded-lg bg-[var(--sevs-navy)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--sevs-navy-hover)] disabled:opacity-60"
                >
                  {actions.tally.isPending ? "Counting…" : "Count the votes"}
                </button>
              )}
            </>
          )}

          {e.status === "CLOSED" && hasResults && !publishRequest && (
            <>
              <p className="mt-1 text-sm text-[var(--sevs-text-body)]">
                {officer
                  ? `Check the results below. Publishing needs ${e.requiredApprovals} approval${e.requiredApprovals === 1 ? "" : "s"} from other staff; members see the results once it is approved.`
                  : "An election officer requests publication next. It then needs approval from other staff."}
              </p>
              {officer && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    onClick={() => setDialog("publish")}
                    className="rounded-lg bg-[var(--sevs-navy)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--sevs-navy-hover)]"
                  >
                    Request publication
                  </button>
                  <button
                    onClick={() => run(() => actions.tally.mutateAsync(), "Votes counted again. The results below are up to date.")}
                    disabled={actions.tally.isPending}
                    className="rounded-lg border border-[var(--sevs-border)] px-4 py-2 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50 disabled:opacity-60"
                  >
                    {actions.tally.isPending ? "Counting…" : "Count again"}
                  </button>
                </div>
              )}
            </>
          )}

          {e.status === "CLOSED" && publishRequest && (
            <>
              <p className="mt-1 text-sm text-[var(--sevs-text-body)]">
                Publication is waiting for approval. The results cannot be counted again until it is decided.
              </p>
              <div className="mt-3">
                <ApprovalRequestCard request={publishRequest} role={role} userId={userId} onDone={setNotice} />
              </div>
            </>
          )}

          {e.resultsPublishedAt && (
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[var(--sevs-text-body)]">
                Published {formatDateTime(e.resultsPublishedAt)}. Members can see these results and the turnout.
              </p>
              <button
                onClick={() => window.print()}
                className="flex items-center gap-2 rounded-lg border border-[var(--sevs-border)] px-3 py-2 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50"
              >
                <Printer className="h-4 w-4" aria-hidden="true" /> Print or save as PDF
              </button>
            </div>
          )}

          {!["ACTIVE", "CLOSED"].includes(e.status) && !e.resultsPublishedAt && (
            <p className="mt-1 text-sm text-[var(--sevs-text-body)]">Results appear here after voting has closed and the votes are counted.</p>
          )}

          {tallyError && !dialog && (
            <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{tallyError}</p>
          )}
        </section>

        {/* The results */}
        {hasResults && (
          <section aria-labelledby="results-heading" className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="results-heading" className="text-lg font-bold text-[var(--sevs-navy)]">Results</h2>
              <p className="text-xs text-[var(--sevs-text-muted)]">
                {e.resultsPublishedAt
                  ? "Official, published results"
                  : `Counted ${formatDateTime(rows[0]!.computedAt)} · not visible to members until published`}
              </p>
            </div>
            {tiedPositions.length > 0 && !e.resultsPublishedAt && (
              <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                <Scale className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  <strong>Tie in {tiedPositions.join(", ")}.</strong> SEVS never breaks a tie on its own. Nobody tied is
                  declared elected. If you publish, the tie is shown to members; resolve it under the SACCO&apos;s
                  by-laws (for example, a run-off election).
                </span>
              </p>
            )}
            <PositionResults results={rows} positions={positions.data ?? []} />
          </section>
        )}
        {hasCount && results.isError && <ErrorPanel message={getApiErrorMessage(results.error)} onRetry={() => results.refetch()} />}
      </div>

      {dialog === "closeEarly" && (
        <ReasonDialog
          title="Close voting early?"
          message={`Voting is scheduled to stay open until ${formatDateTime(e.endDate)}. Members who have not voted will not be able to. This cannot be undone.`}
          label="Reason"
          hint="Members are told this reason, and it is recorded in the audit log."
          required
          minLength={10}
          tone="danger"
          confirmLabel="Close voting"
          isLoading={actions.close.isPending}
          error={errorOf(actions.close)}
          onCancel={() => {
            actions.close.reset();
            setDialog(null);
          }}
          onConfirm={(reason) => void run(() => actions.close.mutateAsync(reason), "Voting closed. Members have been told why. Count the votes next.")}
        />
      )}
      {dialog === "close" && (
        <ConfirmDialog
          title="Close voting now?"
          message="The voting time has ended. Closing records the number of eligible members and lets you count the votes."
          confirmLabel="Close voting"
          isLoading={actions.close.isPending}
          onCancel={() => setDialog(null)}
          onConfirm={() => void run(() => actions.close.mutateAsync(undefined), "Voting closed. Count the votes next.")}
        />
      )}
      {dialog === "publish" && (
        <ConfirmDialog
          title="Request publication?"
          message={`Approvers will see these results as they are now. While the request waits, the votes cannot be counted again.${
            tiedPositions.length ? ` Note: there is a tie in ${tiedPositions.join(", ")}, which members will see as unresolved.` : ""
          } Once ${e.requiredApprovals} other staff approve, every member can see the results.`}
          confirmLabel="Request publication"
          isLoading={actions.requestPublication.isPending}
          onCancel={() => {
            actions.requestPublication.reset();
            setDialog(null);
          }}
          onConfirm={() =>
            void run(
              () => actions.requestPublication.mutateAsync(),
              `Publication requested. It needs ${e.requiredApprovals} approval${e.requiredApprovals === 1 ? "" : "s"} from other staff, who have been notified.`
            )
          }
        />
      )}
      {actions.requestPublication.isError && !dialog && (
        <p role="alert" className="mx-auto max-w-4xl px-4 text-sm text-red-800 sm:px-8">{getApiErrorMessage(actions.requestPublication.error)}</p>
      )}
    </>
  );
}