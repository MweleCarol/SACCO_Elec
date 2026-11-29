"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import type { EditableSettings, FixedRules } from "@/types/api";
import { useAuth } from "@/contexts/AuthContext";
import { useRequestSettingsChange, useSettings } from "@/hooks/useSettings";
import { formatDateTime } from "@/lib/electionStatus";
import { getApiErrorMessage, getApiFieldErrors } from "@/services/api/errors";
import { Topbar } from "@/components/layout/Topbar";
import { ErrorPanel, LoadingCards } from "@/components/ui/LoadState";
import { ApprovalRequestCard } from "@/components/approvals/ApprovalRequestCard";

const REMINDER_CHOICES = [0, 1, 3, 6, 12, 24, 48, 72];
const reminderText = (h: number) => (h === 0 ? "No reminder" : `${h} hour${h === 1 ? "" : "s"} before voting closes`);

// The rules fixed in the server configuration, in words.
function fixedRows(f: FixedRules): { label: string; value: string; why: string }[] {
  return [
    { label: "Two-factor sign-in for staff", value: f.staffTwoFactorRequired ? "Required" : "Optional", why: "Officers, administrators and auditors must use an authenticator app. Members may turn it on." },
    { label: "Approvals for account and settings changes", value: `${f.accountChangeApprovals} other administrator`, why: "Staff roles, two-factor resets and these settings need a second administrator." },
    { label: "Approval requests expire after", value: `${f.approvalRequestExpiryDays} days`, why: "Requests nobody decides stop counting and must be made again." },
    { label: "Rejecting needs a reason", value: f.rejectionNeedsReason ? "Yes" : "No", why: "The person who asked is told why." },
    { label: "Signed-in session", value: `${f.accessTokenLifetime} (renewed for up to ${f.refreshTokenLifetime})`, why: "After this, people sign in again." },
    { label: "Sign-in attempts", value: `${f.signInAttemptsPer15Minutes} per 15 minutes`, why: "Slows down password guessing." },
    { label: "AI questions", value: `${f.aiQuestionsPer15Minutes} per person per 15 minutes`, why: "Limits cost and misuse." },
    { label: "AI service", value: f.aiKeyConfigured ? "Connected" : "Not set up", why: "The AI key is kept on the server and never shown." },
    { label: "Time zone", value: f.timeZone, why: "Used for reminders and governance checks." },
  ];
}

// Settings: a few election defaults an administrator may change (each change
// needs another administrator's approval), and the security rules that are
// fixed in the server configuration. Officers and auditors can read it.
export function SettingsPage() {
  const { user } = useAuth();
  const staff = !!user && user.role !== "MEMBER";
  const settings = useSettings(staff);
  const change = useRequestSettingsChange();
  const ids = { min: useId(), reminder: useId(), member: useId(), copilot: useId(), reason: useId(), reasonHint: useId(), reasonErr: useId() };
  const [form, setForm] = useState<EditableSettings | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const current = settings.data?.editable;

  // Start the form from the current values (and again after they change).
  useEffect(() => {
    if (current) setForm(current);
  }, [current]);

  if (!user) return null;
  if (!staff) {
    return (
      <>
        <Topbar title="Settings" subtitle="" />
        <div className="p-4 sm:p-8">
          <ErrorPanel message="Settings are for election staff. Your own account settings are on your profile." backHref="/profile" backLabel="Go to my profile" />
        </div>
      </>
    );
  }

  const admin = user.role === "ELECTION_ADMINISTRATOR";
  const s = settings.data;
  const pending = s?.pendingChange ?? null;
  const changed = form && current ? (Object.keys(form) as (keyof EditableSettings)[]).filter((k) => form[k] !== current[k]) : [];
  const fieldErrors = change.isError ? getApiFieldErrors(change.error) : [];
  const reasonError = fieldErrors.find((e) => e.field === "reason")?.message;
  const otherError = change.isError ? (fieldErrors.find((e) => e.field !== "reason")?.message ?? (fieldErrors.length ? null : getApiErrorMessage(change.error))) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form || !current || changed.length === 0) return;
    const diff = Object.fromEntries(changed.map((k) => [k, form[k]])) as Partial<EditableSettings>;
    try {
      await change.mutateAsync({ changes: diff, reason: reason.trim() });
      setReason("");
      setNotice("Change requested. It takes effect once another administrator approves it; they have been notified.");
    } catch {
      // shown on the form
    }
  }

  const set = <K extends keyof EditableSettings>(k: K, v: EditableSettings[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const locked = !admin || !!pending;

  return (
    <>
      <Topbar title="Settings" subtitle="Election defaults and the security rules in force" />
      <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-8">
        <div aria-live="polite">
          {notice && (
            <p className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {notice}
            </p>
          )}
        </div>

        {settings.isLoading && <LoadingCards count={2} label="Loading settings…" />}
        {settings.isError && <ErrorPanel message={getApiErrorMessage(settings.error)} onRetry={() => settings.refetch()} />}

        {s?.fixed.devSkipMfa && (
          <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <strong>Development mode:</strong> two-factor codes are skipped at sign-in on this machine (DEV_SKIP_MFA). The server
            refuses to start with this in production.
          </p>
        )}

        {s && form && (
          <form onSubmit={submit} aria-labelledby="editable-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm">
            <h2 id="editable-heading" className="text-base font-bold text-[var(--sevs-navy)]">Election settings</h2>
            <p className="mt-1 text-sm text-[var(--sevs-text-muted)]">
              {admin
                ? "Changes need approval from another administrator before they take effect."
                : "Only election administrators can change these."}{" "}
              Last changed {formatDateTime(s.updatedAt)}
              {s.updatedBy ? ` (requested by ${s.updatedBy})` : ""}.
            </p>

            {pending && (
              <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">
                A change is waiting for approval (below). These settings cannot be changed again until it is decided.
              </p>
            )}

            <fieldset disabled={locked} className="mt-5 space-y-5 disabled:opacity-80">
              <legend className="sr-only">Election settings</legend>
              <div>
                <label htmlFor={ids.min} className="mb-1 block text-sm font-bold text-[var(--sevs-navy)]">Minimum approvals for election actions</label>
                <select
                  id={ids.min}
                  value={form.minimumApprovals}
                  onChange={(e) => set("minimumApprovals", Number(e.target.value))}
                  aria-describedby={`${ids.min}-hint`}
                  className="w-full rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2.5 text-sm sm:w-40"
                >
                  {[2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
                <p id={`${ids.min}-hint`} className="mt-1 text-xs text-[var(--sevs-text-muted)]">
                  Opening voting, rescheduling, cancelling and publishing results need at least this many approvals from people other
                  than the one who asks. New elections start at this number. Raising it also applies to elections that already exist.
                </p>
              </div>

              <div>
                <label htmlFor={ids.reminder} className="mb-1 block text-sm font-bold text-[var(--sevs-navy)]">Remind members who have not voted</label>
                <select
                  id={ids.reminder}
                  value={form.closingReminderHours}
                  onChange={(e) => set("closingReminderHours", Number(e.target.value))}
                  aria-describedby={`${ids.reminder}-hint`}
                  className="w-full rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2.5 text-sm sm:w-auto"
                >
                  {[...new Set([...REMINDER_CHOICES, form.closingReminderHours])].sort((a, b) => a - b).map((h) => (
                    <option key={h} value={h}>{reminderText(h)}</option>
                  ))}
                </select>
                <p id={`${ids.reminder}-hint`} className="mt-1 text-xs text-[var(--sevs-text-muted)]">
                  One notification per election. It uses only whether a member has voted, never how.
                </p>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-bold text-[var(--sevs-navy)]">AI helpers</p>
                <label htmlFor={ids.member} className="flex items-start gap-3 text-sm text-[var(--sevs-text-body)]">
                  <input
                    id={ids.member}
                    type="checkbox"
                    checked={form.memberAssistantEnabled}
                    onChange={(e) => set("memberAssistantEnabled", e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[var(--sevs-navy)]"
                  />
                  <span>
                    <strong>Member help assistant.</strong> The &quot;Need help?&quot; chat that answers members&apos; questions about using SEVS.
                  </span>
                </label>
                <label htmlFor={ids.copilot} className="flex items-start gap-3 text-sm text-[var(--sevs-text-body)]">
                  <input
                    id={ids.copilot}
                    type="checkbox"
                    checked={form.staffCopilotEnabled}
                    onChange={(e) => set("staffCopilotEnabled", e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[var(--sevs-navy)]"
                  />
                  <span>
                    <strong>Staff Copilot.</strong> Operational summaries for officers and administrators. The automatic governance
                    checks keep running either way.
                  </span>
                </label>
              </div>

              {admin && !pending && (
                <div className="border-t border-[var(--sevs-border)] pt-4">
                  {changed.length > 0 && (
                    <div className="mb-3">
                      <label htmlFor={ids.reason} className="mb-1 block text-sm font-bold text-[var(--sevs-navy)]">Reason for the change</label>
                      <textarea
                        id={ids.reason}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        rows={2}
                        maxLength={500}
                        aria-describedby={[ids.reasonHint, reasonError ? ids.reasonErr : ""].filter(Boolean).join(" ")}
                        aria-invalid={reasonError ? true : undefined}
                        className="w-full rounded-lg border border-[var(--sevs-border)] px-3 py-2 text-sm focus:border-[var(--sevs-navy)] focus:outline-none focus:ring-2 focus:ring-[var(--sevs-navy)]/20"
                      />
                      <p id={ids.reasonHint} className="mt-1 text-xs text-[var(--sevs-text-muted)]">At least 10 characters. The approver sees it, and it is kept in the audit log.</p>
                      {reasonError && <p id={ids.reasonErr} role="alert" className="mt-1 text-xs font-semibold text-red-700">{reasonError}</p>}
                    </div>
                  )}
                  {otherError && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{otherError}</p>}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={changed.length === 0 || change.isPending}
                      className="rounded-lg bg-[var(--sevs-navy)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--sevs-navy-hover)] disabled:opacity-60"
                    >
                      {change.isPending ? "Sending…" : changed.length === 0 ? "No changes" : `Request approval (${changed.length} change${changed.length === 1 ? "" : "s"})`}
                    </button>
                    {changed.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setForm(current ?? null);
                          change.reset();
                        }}
                        className="rounded-lg border border-[var(--sevs-border)] px-4 py-2 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50"
                      >
                        Undo changes
                      </button>
                    )}
                  </div>
                </div>
              )}
            </fieldset>
          </form>
        )}

        {/* Outside the form: its Approve and Reject buttons must not submit it. */}
        {pending && (
          <section aria-labelledby="pending-heading">
            <h2 id="pending-heading" className="mb-2 text-sm font-bold uppercase tracking-wide text-[var(--sevs-text-muted)]">Waiting for approval</h2>
            <ApprovalRequestCard request={pending} role={user.role} userId={user.id} onDone={setNotice} />
          </section>
        )}

        {s && (
          <section aria-labelledby="fixed-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm">
            <h2 id="fixed-heading" className="flex items-center gap-2 text-base font-bold text-[var(--sevs-navy)]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Security rules
            </h2>
            <p className="mt-1 flex items-start gap-1.5 text-sm text-[var(--sevs-text-muted)]">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Fixed in the server configuration, so they cannot be weakened from a browser. Changing one means redeploying the server.
            </p>
            <dl className="mt-4 divide-y divide-[var(--sevs-border)]">
              {fixedRows(s.fixed).map((row) => (
                <div key={row.label} className="grid gap-1 py-3 sm:grid-cols-[minmax(0,16rem)_1fr] sm:gap-4">
                  <dt className="text-sm font-semibold text-[var(--sevs-navy)]">{row.label}</dt>
                  <dd className="text-sm text-[var(--sevs-text-body)]">
                    <span className="font-semibold">{row.value}</span>
                    <span className="block text-xs text-[var(--sevs-text-muted)]">{row.why}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>
    </>
  );
}