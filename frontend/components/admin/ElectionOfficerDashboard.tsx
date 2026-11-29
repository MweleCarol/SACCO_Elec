"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, CheckCircle2, ClipboardCheck, FilePenLine, Radio, ShieldAlert, Trophy, UserCheck, Vote } from "lucide-react";
import type { ApprovalRequest, Election } from "@/types/api";
import { useAuth } from "@/contexts/AuthContext";
import { useOpenApprovals } from "@/hooks/useApprovals";
import { useElectionList } from "@/hooks/useElections";
import { useRecentTurnout } from "@/hooks/useAdminOverview";
import { useLiveTurnout, usePendingApplications } from "@/hooks/useOfficerOverview";
import { useOpenInsightCounts } from "@/hooks/useAi";
import { formatDateTime } from "@/lib/electionStatus";
import { staffStage, STAFF_TABS } from "@/lib/staffElectionStatus";
import { StatCard } from "@/components/dashboard/StatCard";
import { CopilotShortcut } from "@/components/ai/CopilotShortcut";
import { ElectionStageChart, LiveTurnoutMeters, TurnoutChart } from "@/components/admin/AdminCharts";
import { ACCOUNT_ACTIONS, ACTION_LABEL } from "@/components/approvals/ApprovalRequestCard";

// Election requests this officer can decide now: open, not theirs, not
// already decided by them. Account and settings requests are for
// administrators only.
function decidableBy(r: ApprovalRequest, userId: string): boolean {
  if (r.status !== "PENDING" || r.requestedById === userId || ACCOUNT_ACTIONS.includes(r.actionType)) return false;
  return !r.decisions?.some((d) => d.approverId === userId);
}

type Step = { key: string; icon: ReactNode; title: string; detail: string; href: string; action: string };

// At most 3 of each kind, so one busy kind does not hide the others; the
// rest are summed up in one row that opens the full list.
function capped(items: Step[], more: (count: number) => Step): Step[] {
  return items.length <= 3 ? items : [...items.slice(0, 3), more(items.length - 3)];
}

// The election officer's home: first the work waiting for them, election by
// election, then voting in progress, then the wider picture. Live data only.
export function ElectionOfficerDashboard() {
  const { user } = useAuth();
  const elections = useElectionList();
  const approvals = useOpenApprovals();
  const all = elections.data ?? [];
  const applications = usePendingApplications(all);
  const live = useLiveTurnout(all);
  const recent = useRecentTurnout(all);
  const insights = useOpenInsightCounts();
  if (!user) return null;

  const open = approvals.data ?? [];
  const forMe = open.filter((r) => decidableBy(r, user.id));
  const publicationWaiting = new Set(open.filter((r) => r.actionType === "RESULT_PUBLICATION").map((r) => r.electionId));
  const drafts = all.filter((e) => staffStage(e) === "DRAFT");
  const toCount = all.filter((e) => staffStage(e) === "CLOSED" && !publicationWaiting.has(e.id));
  const votingNow = all.filter((e) => e.status === "ACTIVE");
  const highRisk = insights.counts.HIGH;

  const steps: Step[] = [
    ...capped(forMe.map((r) => ({
      key: `approve-${r.id}`,
      icon: <ClipboardCheck className="h-5 w-5" aria-hidden="true" />,
      title: `${ACTION_LABEL[r.actionType] ?? "Request"}${r.election ? ` · ${r.election.name}` : ""}`,
      detail: `${r.approveCount} of ${r.requiredApprovals} approvals · asked by ${r.requestedBy?.fullName ?? "staff"}`,
      href: "/approvals",
      action: "Decide",
    })), (k) => ({
      key: "approve-more", icon: <ClipboardCheck className="h-5 w-5" aria-hidden="true" />,
      title: `${k} more request${k === 1 ? "" : "s"} for you to decide`, detail: "All on the Approvals page.", href: "/approvals", action: "Open approvals",
    })),
    ...capped(applications.rows.map(({ election: e, waiting }) => ({
      key: `apps-${e.id}`,
      icon: <UserCheck className="h-5 w-5" aria-hidden="true" />,
      title: `${waiting} candidate application${waiting === 1 ? "" : "s"} to review · ${e.name}`,
      detail: "Approve or reject each one. Voting can open once every position has an approved candidate.",
      href: `/elections/${e.id}`,
      action: "Review",
    })), (k) => ({
      key: "apps-more", icon: <UserCheck className="h-5 w-5" aria-hidden="true" />,
      title: `Applications waiting in ${k} more election${k === 1 ? "" : "s"}`, detail: "Open each election to review them.", href: "/elections", action: "Open elections",
    })),
    ...capped(toCount.map((e) => ({
      key: `count-${e.id}`,
      icon: <Trophy className="h-5 w-5" aria-hidden="true" />,
      title: `Voting has closed · ${e.name}`,
      detail: "Count the votes, check them, then request publication.",
      href: `/results/${e.id}`,
      action: "Open results",
    })), (k) => ({
      key: "count-more", icon: <Trophy className="h-5 w-5" aria-hidden="true" />,
      title: `${k} more closed election${k === 1 ? "" : "s"} to count`, detail: "Listed under Voting closed on the Results page.", href: "/results", action: "Open results",
    })),
    ...capped(drafts.map((e) => ({
      key: `draft-${e.id}`,
      icon: <FilePenLine className="h-5 w-5" aria-hidden="true" />,
      title: `Draft · ${e.name}`,
      detail: "Add the positions, then submit it for an administrator's review.",
      href: `/elections/${e.id}`,
      action: "Continue",
    })), (k) => ({
      key: "draft-more", icon: <FilePenLine className="h-5 w-5" aria-hidden="true" />,
      title: `${k} more draft${k === 1 ? "" : "s"}`, detail: "Listed under In preparation on the Elections page.", href: "/elections", action: "Open elections",
    })),
  ];
  const loadingSteps = elections.isLoading || approvals.isLoading || applications.isLoading;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
      {/* Work waiting for this officer */}
      <section aria-labelledby="steps-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="steps-heading" className="text-lg font-bold text-[var(--sevs-navy)]">Your next steps</h2>
          <Link href="/elections/new" className="text-sm font-bold text-[var(--sevs-navy)] hover:underline">New election</Link>
        </div>
        {loadingSteps ? (
          <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">Checking…</p>
        ) : elections.isError ? (
          <p className="mt-2 text-sm text-red-800">Elections could not be loaded. Refresh the page to try again.</p>
        ) : steps.length === 0 ? (
          <p className="mt-2 flex items-center gap-2 text-sm text-green-900">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Nothing is waiting for you right now.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--sevs-border)]">
            {steps.map((s) => (
              <li key={s.key} className="flex flex-wrap items-center gap-3 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-800">{s.icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold text-[var(--sevs-navy)]">{s.title}</p>
                  <p className="text-xs text-[var(--sevs-text-body)]">{s.detail}</p>
                </div>
                <Link
                  href={s.href}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--sevs-border)] px-3 py-1.5 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50"
                >
                  {s.action}
                  <span className="sr-only">: {s.title}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Numbers */}
      <section aria-label="Summary">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Voting now"
            value={elections.isLoading ? "…" : votingNow.length}
            hint={`${all.length} election${all.length === 1 ? "" : "s"} in total`}
            icon={<Vote className="h-4 w-4" aria-hidden="true" />}
            iconTone="green"
          />
          <StatCard
            label="Applications to review"
            value={applications.isLoading ? "…" : applications.total}
            hint="Candidate applications waiting"
            icon={<UserCheck className="h-4 w-4" aria-hidden="true" />}
            iconTone="amber"
          />
          <StatCard
            label="Approvals you can decide"
            value={approvals.isLoading ? "…" : forMe.length}
            hint={`${open.filter((r) => !ACCOUNT_ACTIONS.includes(r.actionType)).length} election requests waiting`}
            icon={<ClipboardCheck className="h-4 w-4" aria-hidden="true" />}
            iconTone="navy"
          />
          <StatCard
            label="Results to count"
            value={elections.isLoading ? "…" : toCount.length}
            hint="Voting closed, publication not requested"
            icon={<BarChart3 className="h-4 w-4" aria-hidden="true" />}
            iconTone="red"
          />
        </div>
      </section>

      {/* Voting in progress */}
      <section aria-labelledby="live-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="live-heading" className="text-base font-bold text-[var(--sevs-navy)]">Turnout so far</h2>
          {votingNow.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-2.5 py-1 text-xs font-bold text-green-800 ring-1 ring-inset ring-green-600/20">
              <Radio className="h-3.5 w-3.5 motion-safe:animate-pulse" aria-hidden="true" />
              Live · updates every 30 seconds
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-[var(--sevs-text-muted)]">
          Elections where voting is open. Members do not see turnout until results are published, and how people voted is never shown
          while voting is open.
          {live.updatedAt > 0 && votingNow.length > 0 && <> Last updated {formatDateTime(new Date(live.updatedAt).toISOString())}.</>}
        </p>
        <LiveTurnoutMeters rows={live.rows} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="stages-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="stages-heading" className="text-base font-bold text-[var(--sevs-navy)]">Elections</h2>
            <Link href="/elections" className="text-sm font-bold text-[var(--sevs-navy)] hover:underline">All elections</Link>
          </div>
          {elections.isLoading ? (
            <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">Loading…</p>
          ) : (
            <ElectionStageChart
              rows={STAFF_TABS.filter((t) => t.stages).map((t) => ({
                label: t.label,
                count: all.filter((e: Election) => t.stages!.includes(staffStage(e))).length,
              }))}
            />
          )}
        </section>

        <section aria-labelledby="flags-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm">
          <h2 id="flags-heading" className="flex items-center gap-2 text-base font-bold text-[var(--sevs-navy)]">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" /> Governance checks
          </h2>
          {insights.isLoading ? (
            <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">Loading…</p>
          ) : (
            <>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                {(["HIGH", "MEDIUM", "LOW"] as const).map((level) => (
                  <div key={level} className="rounded-xl border border-[var(--sevs-border)] bg-[var(--sevs-bg)] px-2 py-2">
                    <dt className="text-xs font-semibold text-[var(--sevs-text-muted)]">{level === "HIGH" ? "High risk" : level === "MEDIUM" ? "Medium" : "Low"}</dt>
                    <dd className="text-xl font-extrabold text-[var(--sevs-navy)]">{insights.counts[level] ?? "…"}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-sm text-[var(--sevs-text-body)]">
                {highRisk ? `${highRisk} high-risk flag${highRisk === 1 ? "" : "s"} not yet reviewed.` : "No high-risk flags waiting."}{" "}
                <Link href="/ai-governance" className="font-bold text-[var(--sevs-navy)] hover:underline">Open AI Insights</Link>
              </p>
            </>
          )}
        </section>

        <section aria-labelledby="turnout-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="turnout-heading" className="text-base font-bold text-[var(--sevs-navy)]">Turnout in recent elections</h2>
            <Link href="/results" className="text-sm font-bold text-[var(--sevs-navy)] hover:underline">All results</Link>
          </div>
          <p className="mt-1 text-xs text-[var(--sevs-text-muted)]">Share of eligible members who voted, for the last elections whose voting has closed.</p>
          {elections.isLoading || recent.isLoading ? (
            <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">Loading…</p>
          ) : (
            <TurnoutChart rows={recent.rows} />
          )}
        </section>

        <div className="lg:col-span-2">
          <CopilotShortcut description="Ask for a summary of where each election stands, or what needs doing before voting opens." />
        </div>
      </div>
    </div>
  );
}