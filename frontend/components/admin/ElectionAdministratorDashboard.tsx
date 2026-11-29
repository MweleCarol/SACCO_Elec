"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardCheck, RefreshCw, Settings, ShieldAlert, UserPlus, Users, Vote } from "lucide-react";
import type { ApprovalRequest, Election } from "@/types/api";
import { useAuth } from "@/contexts/AuthContext";
import { useOpenApprovals } from "@/hooks/useApprovals";
import { useElectionList } from "@/hooks/useElections";
import { useAccountCounts, useRecentTurnout } from "@/hooks/useAdminOverview";
import { useSyncRuns } from "@/hooks/useMembershipSync";
import { useSettings } from "@/hooks/useSettings";
import { useOpenInsightCounts } from "@/hooks/useAi";
import { formatDateTime } from "@/lib/electionStatus";
import { staffStage, STAFF_TABS } from "@/lib/staffElectionStatus";
import { StatCard } from "@/components/dashboard/StatCard";
import { CopilotShortcut } from "@/components/ai/CopilotShortcut";
import { ElectionStageChart, MemberStatusBar, TurnoutChart } from "@/components/admin/AdminCharts";
import { ACCOUNT_ACTIONS, ACTION_LABEL } from "@/components/approvals/ApprovalRequestCard";

const n = (x: number | undefined) => (x === undefined ? "…" : x.toLocaleString("en-KE"));

// Requests this administrator can decide now: open, not theirs, not about
// them, and not already decided by them.
function decidableBy(r: ApprovalRequest, userId: string): boolean {
  if (r.status !== "PENDING" || r.requestedById === userId) return false;
  if (ACCOUNT_ACTIONS.includes(r.actionType) && r.resourceId === userId) return false;
  return !r.decisions?.some((d) => d.approverId === userId);
}

function requestTitle(r: ApprovalRequest): string {
  const what = r.payload && "newAccount" in r.payload && r.payload.newAccount ? "Activate a new staff account" : ACTION_LABEL[r.actionType] ?? "Request";
  const about = r.election?.name ?? (r.payload && "fullName" in r.payload ? r.payload.fullName : null);
  return about ? `${what} · ${about}` : what;
}

// The election administrator's home: first what needs them now, then the
// state of accounts, elections, membership imports and settings. Everything
// comes from the live system.
export function ElectionAdministratorDashboard() {
  const { user } = useAuth();
  const approvals = useOpenApprovals();
  const elections = useElectionList();
  const accounts = useAccountCounts();
  const runs = useSyncRuns();
  const settings = useSettings();
  const insights = useOpenInsightCounts();
  const turnout = useRecentTurnout(elections.data ?? []);
  if (!user) return null;

  const forMe = (approvals.data ?? []).filter((r) => decidableBy(r, user.id));
  const toReview: Election[] = (elections.data ?? []).filter((e) => e.status === "PENDING_APPROVAL");
  const highRisk = insights.counts.HIGH;
  const all = elections.data ?? [];
  const votingNow = all.filter((e) => staffStage(e) === "VOTING").length;
  const lastRun = runs.data?.[0];
  const s = settings.data;

  const attention: { key: string; icon: ReactNode; text: string; href: string; action: string }[] = [
    ...(forMe.length
      ? [{
          key: "approvals",
          icon: <ClipboardCheck className="h-5 w-5" aria-hidden="true" />,
          text: `${forMe.length} request${forMe.length === 1 ? "" : "s"} waiting for your decision`,
          href: "/approvals",
          action: "Review",
        }]
      : []),
    ...toReview.map((e) => ({
      key: `review-${e.id}`,
      icon: <Vote className="h-5 w-5" aria-hidden="true" />,
      text: `"${e.name}" was submitted for your review`,
      href: `/elections/${e.id}`,
      action: "Review",
    })),
    ...(accounts.staffWaiting
      ? [{
          key: "staff",
          icon: <UserPlus className="h-5 w-5" aria-hidden="true" />,
          text: `${accounts.staffWaiting} new staff account${accounts.staffWaiting === 1 ? "" : "s"} not yet active (waiting for approval or asked again)`,
          href: "/users",
          action: "Open Users",
        }]
      : []),
    ...(highRisk
      ? [{
          key: "risk",
          icon: <ShieldAlert className="h-5 w-5" aria-hidden="true" />,
          text: `${highRisk} high-risk governance flag${highRisk === 1 ? "" : "s"} not yet reviewed`,
          href: "/ai-governance",
          action: "Look",
        }]
      : []),
  ];
  const attentionLoading = approvals.isLoading || elections.isLoading;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
      {/* What needs this administrator now */}
      <section aria-labelledby="attention-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm">
        <h2 id="attention-heading" className="text-lg font-bold text-[var(--sevs-navy)]">Needs your attention</h2>
        {attentionLoading ? (
          <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">Checking…</p>
        ) : attention.length === 0 ? (
          <p className="mt-2 flex items-center gap-2 text-sm text-green-900">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Nothing needs you right now.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--sevs-border)]">
            {attention.map((a) => (
              <li key={a.key} className="flex flex-wrap items-center gap-3 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-800">{a.icon}</span>
                <p className="min-w-0 flex-1 text-sm font-semibold text-[var(--sevs-text-body)]">{a.text}</p>
                <Link
                  href={a.href}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--sevs-border)] px-3 py-1.5 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50"
                >
                  {a.action}
                  <span className="sr-only">: {a.text}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {forMe.length > 0 && (
          <ul className="mt-1 space-y-1 border-t border-[var(--sevs-border)] pt-3 text-sm text-[var(--sevs-text-body)]">
            {forMe.slice(0, 4).map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2">
                <span className="min-w-0">{requestTitle(r)}</span>
                <span className="text-xs text-[var(--sevs-text-muted)]">
                  {r.approveCount} of {r.requiredApprovals} · from {r.requestedBy?.fullName ?? "staff"}
                </span>
              </li>
            ))}
            {forMe.length > 4 && <li className="text-xs text-[var(--sevs-text-muted)]">…and {forMe.length - 4} more on the Approvals page.</li>}
          </ul>
        )}
      </section>

      {/* Numbers */}
      <section aria-label="Summary">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Members"
            value={n(accounts.members)}
            hint={accounts.membersRegistered === undefined ? undefined : `${n(accounts.membersRegistered)} have registered a login`}
            icon={<Users className="h-4 w-4" aria-hidden="true" />}
            iconTone="navy"
          />
          <StatCard
            label="Voting now"
            value={elections.isLoading ? "…" : votingNow}
            hint={`${all.length} election${all.length === 1 ? "" : "s"} in total`}
            icon={<Vote className="h-4 w-4" aria-hidden="true" />}
            iconTone="green"
          />
          <StatCard
            label="Approvals waiting"
            value={approvals.isLoading ? "…" : (approvals.data ?? []).length}
            hint={`${forMe.length} you can decide`}
            icon={<ClipboardCheck className="h-4 w-4" aria-hidden="true" />}
            iconTone="amber"
          />
          <StatCard
            label="Suspended accounts"
            value={n(accounts.suspended)}
            hint="Cannot sign in until reactivated"
            icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
            iconTone="red"
          />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Elections by stage */}
        <section aria-labelledby="stages-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="stages-heading" className="text-base font-bold text-[var(--sevs-navy)]">Elections</h2>
            <Link href="/elections" className="text-sm font-bold text-[var(--sevs-navy)] hover:underline">All elections</Link>
          </div>
          {elections.isError ? (
            <p className="mt-2 text-sm text-red-800">Elections could not be loaded.</p>
          ) : elections.isLoading ? (
            <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">Loading…</p>
          ) : (
            <ElectionStageChart
              rows={STAFF_TABS.filter((t) => t.stages).map((t) => ({
                label: t.label,
                count: all.filter((e) => t.stages!.includes(staffStage(e))).length,
              }))}
            />
          )}
        </section>

        {/* Membership */}
        <section aria-labelledby="sync-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="sync-heading" className="flex items-center gap-2 text-base font-bold text-[var(--sevs-navy)]">
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> Membership
            </h2>
            <Link href="/membership-sync" className="text-sm font-bold text-[var(--sevs-navy)] hover:underline">Import members</Link>
          </div>
          {runs.isLoading ? (
            <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">Loading…</p>
          ) : lastRun ? (
            <div className="mt-3 text-sm text-[var(--sevs-text-body)]">
              <p>
                Last import <strong>{formatDateTime(lastRun.ranAt)}</strong> by {lastRun.ranBy ?? "an administrator"}.
              </p>
              <p className="mt-1">
                {n(lastRun.recordsCreated)} new, {n(lastRun.recordsUpdated)} updated
                {lastRun.recordsFailed > 0 && <span className="font-semibold text-red-800">, {n(lastRun.recordsFailed)} with problems</span>}.
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-[var(--sevs-text-body)]">No members have been imported yet.</p>
          )}
          <h3 className="mt-4 text-sm font-bold text-[var(--sevs-navy)]">Member accounts</h3>
          {accounts.membersRegistered !== undefined && accounts.membersPending !== undefined && accounts.membersBlocked !== undefined ? (
            <MemberStatusBar registered={accounts.membersRegistered} pending={accounts.membersPending} blocked={accounts.membersBlocked} />
          ) : (
            <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">Loading…</p>
          )}
        </section>

        {/* Turnout */}
        <section aria-labelledby="turnout-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="turnout-heading" className="text-base font-bold text-[var(--sevs-navy)]">Turnout in recent elections</h2>
            <Link href="/results" className="text-sm font-bold text-[var(--sevs-navy)] hover:underline">All results</Link>
          </div>
          <p className="mt-1 text-xs text-[var(--sevs-text-muted)]">Share of eligible members who voted, for the last elections whose voting has closed.</p>
          {elections.isLoading || turnout.isLoading ? (
            <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">Loading…</p>
          ) : (
            <TurnoutChart rows={turnout.rows} />
          )}
        </section>

        {/* Settings */}
        <section aria-labelledby="settings-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="settings-heading" className="flex items-center gap-2 text-base font-bold text-[var(--sevs-navy)]">
              <Settings className="h-4 w-4" aria-hidden="true" /> Settings
            </h2>
            <Link href="/settings" className="text-sm font-bold text-[var(--sevs-navy)] hover:underline">Open settings</Link>
          </div>
          {s ? (
            <dl className="mt-3 divide-y divide-[var(--sevs-border)] text-sm">
              <div className="flex justify-between gap-2 py-2">
                <dt>Minimum approvals for election actions</dt>
                <dd className="font-bold text-[var(--sevs-navy)]">{s.editable.minimumApprovals}</dd>
              </div>
              <div className="flex justify-between gap-2 py-2">
                <dt>Reminder before voting closes</dt>
                <dd className="font-bold text-[var(--sevs-navy)]">{s.editable.closingReminderHours ? `${s.editable.closingReminderHours} h` : "Off"}</dd>
              </div>
              <div className="flex justify-between gap-2 py-2">
                <dt>Member help assistant / Copilot</dt>
                <dd className="font-bold text-[var(--sevs-navy)]">
                  {s.editable.memberAssistantEnabled ? "On" : "Off"} / {s.editable.staffCopilotEnabled ? "On" : "Off"}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="mt-2 text-sm text-[var(--sevs-text-muted)]">Loading…</p>
          )}
          {s?.pendingChange && <p className="mt-2 text-xs font-semibold text-amber-900">A settings change is waiting for approval.</p>}
          {s?.fixed.devSkipMfa && <p className="mt-2 text-xs font-semibold text-amber-900">Development mode: two-factor codes are skipped at sign-in.</p>}
        </section>

        <CopilotShortcut description="Ask for a summary of election status, this week's audit activity, or open governance flags." />
      </div>
    </div>
  );
}