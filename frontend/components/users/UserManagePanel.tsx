"use client";

import { useId, useState } from "react";
import Link from "next/link";
import type { User, UserRole } from "@/types/api";
import { useUserActions } from "@/hooks/useUsers";
import { useAccountRequests } from "@/hooks/useApprovals";
import { formatRoleLabel } from "@/lib/format";
import { getApiErrorMessage, getApiFieldErrors } from "@/services/api/errors";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ReasonDialog } from "@/components/ui/ReasonDialog";
import { ApprovalRequestCard } from "@/components/approvals/ApprovalRequestCard";
import { isStaff } from "@/components/users/userDisplay";

const ROLES: UserRole[] = [
  "MEMBER",
  "ELECTION_OFFICER",
  "ELECTION_ADMINISTRATOR",
  "AUDITOR",
];
type StatusAction = "SUSPENDED" | "ACTIVE" | "DEACTIVATED";

const STATUS_COPY: Record<
  StatusAction,
  {
    title: string;
    message: (name: string, staff: boolean) => string;
    confirm: string;
    done: string;
  }
> = {
  SUSPENDED: {
    title: "Suspend this account?",
    message: (n, staff) =>
      `${n} is signed out at once and cannot sign in until reactivated.${staff ? " Other administrators are told." : ""}`,
    confirm: "Suspend",
    done: "Account suspended.",
  },
  ACTIVE: {
    title: "Reactivate this account?",
    message: (n) => `${n} can sign in again straight away.`,
    confirm: "Reactivate",
    done: "Account reactivated.",
  },
  DEACTIVATED: {
    title: "Deactivate this account?",
    message: (n, staff) =>
      `${n} can no longer sign in. The account and its history are kept for the audit log.${staff ? " Other administrators are told." : ""}`,
    confirm: "Deactivate",
    done: "Account deactivated.",
  },
};

// What an administrator can do to one account. Suspending, reactivating and
// deactivating are immediate. Changing a role and resetting two-factor
// sign-in are requests that another administrator must approve; any such
// request about this person is shown here so it can be decided in place.
export function UserManagePanel({
  user,
  me,
  onNotice,
}: {
  user: User;
  me: User;
  onNotice: (m: string) => void;
}) {
  const actions = useUserActions();
  const requests = useAccountRequests(user.id);
  const [dialog, setDialog] = useState<StatusAction | "mfa" | null>(null);
  const [role, setRole] = useState<UserRole | "">("");
  const [reason, setReason] = useState("");
  const roleId = useId();
  const reasonId = useId();
  const reasonHint = useId();
  const reasonErr = useId();
  const self = user.id === me.id;
  const staff = isStaff(user);
  const waitingNewStaff = staff && user.status === "PENDING_ACTIVATION";
  const open = (requests.data ?? []).filter((r) => r.status === "PENDING");
  const past = (requests.data ?? [])
    .filter((r) => r.status !== "PENDING")
    .slice(0, 3);
  const roleWaiting = open.some((r) => r.actionType === "USER_ROLE_CHANGE");
  const mfaWaiting = open.some((r) => r.actionType === "USER_MFA_RESET");

  const roleFieldErrors = actions.requestRole.isError
    ? getApiFieldErrors(actions.requestRole.error)
    : [];
  const roleError =
    roleFieldErrors.find((e) => e.field === "reason")?.message ??
    (actions.requestRole.isError && roleFieldErrors.length === 0
      ? getApiErrorMessage(actions.requestRole.error)
      : undefined);

  async function changeStatus(status: StatusAction) {
    try {
      await actions.setStatus.mutateAsync({ userId: user.id, status });
      setDialog(null);
      onNotice(`${user.fullName}: ${STATUS_COPY[status].done}`);
    } catch {
      setDialog(null);
    }
  }

  async function submitRole(e: React.FormEvent) {
    e.preventDefault();
    const target = waitingNewStaff ? user.role : role;
    if (!target) return;
    try {
      await actions.requestRole.mutateAsync({
        userId: user.id,
        role: target,
        reason: reason.trim(),
      });
      setRole("");
      setReason("");
      onNotice(
        `Requested. Another administrator must approve it before ${user.fullName}'s role changes.`,
      );
    } catch {
      // shown under the form
    }
  }

  async function submitMfa(text: string) {
    try {
      await actions.requestMfaReset.mutateAsync({
        userId: user.id,
        reason: text,
      });
      setDialog(null);
      onNotice(
        `Two-factor reset requested for ${user.fullName}. Another administrator must approve it.`,
      );
    } catch {
      // shown in the dialog
    }
  }

  if (self) {
    return (
      <p className="text-sm text-[var(--sevs-text-body)]">
        This is your account. Change your email, password or two-factor sign-in
        on{" "}
        <Link
          href="/profile"
          className="font-bold text-[var(--sevs-navy)] underline"
        >
          your profile
        </Link>
        . Your role and status can only be changed by another administrator.
      </p>
    );
  }

  const statusError = actions.setStatus.isError
    ? getApiErrorMessage(actions.setStatus.error)
    : null;

  return (
    <div className="space-y-5">
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="font-semibold text-[var(--sevs-navy)]">Email</dt>
        <dd className="break-words text-[var(--sevs-text-body)]">
          {user.email}
        </dd>
        {user.membershipNumber && (
          <>
            <dt className="font-semibold text-[var(--sevs-navy)]">
              Membership number
            </dt>
            <dd className="text-[var(--sevs-text-body)]">
              {user.membershipNumber}
            </dd>
          </>
        )}
        <dt className="font-semibold text-[var(--sevs-navy)]">
          Two-factor sign-in
        </dt>
        <dd className="text-[var(--sevs-text-body)]">
          {user.mfaEnabled
            ? "On"
            : staff
              ? "Not set up yet (asked for at next sign-in)"
              : "Off"}
        </dd>
      </dl>

      {/* Requests about this person */}
      {open.length > 0 && (
        <section aria-label="Waiting for approval" className="space-y-3">
          {open.map((r) => (
            <ApprovalRequestCard
              key={r.id}
              request={r}
              role={me.role}
              userId={me.id}
              onDone={onNotice}
            />
          ))}
        </section>
      )}

      {/* Role */}
      {user.status !== "DEACTIVATED" && (
        <form
          onSubmit={submitRole}
          className="rounded-xl border border-[var(--sevs-border)] p-4"
          aria-labelledby={`${roleId}-h`}
        >
          <h4
            id={`${roleId}-h`}
            className="text-sm font-bold text-[var(--sevs-navy)]"
          >
            {waitingNewStaff
              ? "Ask again for this account to be approved"
              : "Change role"}
          </h4>
          <p className="mt-1 text-xs text-[var(--sevs-text-muted)]">
            {waitingNewStaff
              ? `This new ${formatRoleLabel(user.role)} account is not active. If the last request was rejected or expired, ask again.`
              : `Now: ${formatRoleLabel(user.role)}. Another administrator must approve the change; then ${user.fullName} is signed out so it takes effect.`}
          </p>
          {roleWaiting ? (
            <p className="mt-2 text-sm text-[var(--sevs-text-body)]">
              A request is already waiting (above).
            </p>
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,12rem)_1fr]">
              {!waitingNewStaff && (
                <div>
                  <label
                    htmlFor={roleId}
                    className="mb-1 block text-xs font-bold text-[var(--sevs-navy)]"
                  >
                    New role
                  </label>
                  <select
                    id={roleId}
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    required
                    className="w-full rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="">Choose…</option>
                    {ROLES.filter(
                      (r) =>
                        r !== user.role &&
                        (r !== "MEMBER" || user.membershipNumber),
                    ).map((r) => (
                      <option key={r} value={r}>
                        {formatRoleLabel(r)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className={waitingNewStaff ? "sm:col-span-2" : undefined}>
                <label
                  htmlFor={reasonId}
                  className="mb-1 block text-xs font-bold text-[var(--sevs-navy)]"
                >
                  Reason
                </label>
                <textarea
                  id={reasonId}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2}
                  maxLength={500}
                  aria-describedby={[reasonHint, roleError ? reasonErr : ""]
                    .filter(Boolean)
                    .join(" ")}
                  aria-invalid={roleError ? true : undefined}
                  className="w-full rounded-lg border border-[var(--sevs-border)] px-3 py-2 text-sm focus:border-[var(--sevs-navy)] focus:outline-none focus:ring-2 focus:ring-[var(--sevs-navy)]/20"
                />
                <p
                  id={reasonHint}
                  className="mt-1 text-xs text-[var(--sevs-text-muted)]"
                >
                  At least 10 characters. The approver sees it, and it is kept
                  in the audit log.
                </p>
                {roleError && (
                  <p
                    id={reasonErr}
                    role="alert"
                    className="mt-1 text-xs font-semibold text-red-700"
                  >
                    {roleError}
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={
                    actions.requestRole.isPending || (!waitingNewStaff && !role)
                  }
                  className="rounded-lg bg-[var(--sevs-navy)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--sevs-navy-hover)] disabled:opacity-60"
                >
                  {actions.requestRole.isPending
                    ? "Sending…"
                    : "Request approval"}
                </button>
              </div>
            </div>
          )}
        </form>
      )}

      {/* Immediate actions */}
      <div className="flex flex-wrap gap-2">
        {user.mfaEnabled && !mfaWaiting && (
          <button
            onClick={() => setDialog("mfa")}
            className="rounded-lg border border-[var(--sevs-border)] px-3 py-2 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50"
          >
            Reset two-factor sign-in
          </button>
        )}
        {user.status === "ACTIVE" && (
          <button
            onClick={() => setDialog("SUSPENDED")}
            className="rounded-lg border border-red-300 px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-50"
          >
            Suspend
          </button>
        )}
        {user.status === "SUSPENDED" && (
          <button
            onClick={() => setDialog("ACTIVE")}
            className="rounded-lg border border-[var(--sevs-border)] px-3 py-2 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50"
          >
            Reactivate
          </button>
        )}
        {user.status !== "DEACTIVATED" && (
          <button
            onClick={() => setDialog("DEACTIVATED")}
            className="rounded-lg border border-red-300 px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-50"
          >
            Deactivate
          </button>
        )}
      </div>
      {statusError && !dialog && (
        <p role="alert" className="text-sm text-red-800">
          {statusError}
        </p>
      )}

      {past.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-bold text-[var(--sevs-navy)]">
            Earlier requests ({past.length})
          </summary>
          <div className="mt-3 space-y-3">
            {past.map((r) => (
              <ApprovalRequestCard
                key={r.id}
                request={r}
                role={me.role}
                userId={me.id}
                onDone={onNotice}
              />
            ))}
          </div>
        </details>
      )}

      {dialog && dialog !== "mfa" && (
        <ConfirmDialog
          title={STATUS_COPY[dialog].title}
          message={STATUS_COPY[dialog].message(user.fullName, staff)}
          confirmLabel={STATUS_COPY[dialog].confirm}
          tone={dialog === "ACTIVE" ? "default" : "danger"}
          isLoading={actions.setStatus.isPending}
          onCancel={() => setDialog(null)}
          onConfirm={() => void changeStatus(dialog)}
        />
      )}
      {dialog === "mfa" && (
        <ReasonDialog
          title="Reset two-factor sign-in?"
          message={`Use this when ${user.fullName} has lost their phone and backup codes. Once another administrator approves, two-factor is turned off, their backup codes stop working and they are signed out.${staff ? " They must set it up again when they next sign in." : ""}`}
          label="Reason"
          hint="At least 10 characters. The approver sees it. Check who is asking before you request this."
          required
          minLength={10}
          confirmLabel="Request reset"
          isLoading={actions.requestMfaReset.isPending}
          error={
            actions.requestMfaReset.isError
              ? (getApiFieldErrors(actions.requestMfaReset.error)[0]?.message ??
                getApiErrorMessage(actions.requestMfaReset.error))
              : null
          }
          onCancel={() => {
            actions.requestMfaReset.reset();
            setDialog(null);
          }}
          onConfirm={(t) => void submitMfa(t)}
        />
      )}
    </div>
  );
}
