"use client";

import { useId, useRef, useState } from "react";
import { Copy, KeyRound } from "lucide-react";
import type { CreatedStaffAccount, UserRole } from "@/types/api";
import { useUserActions } from "@/hooks/useUsers";
import { formatRoleLabel } from "@/lib/format";
import { getApiErrorMessage, getApiFieldErrors } from "@/services/api/errors";
import { FormField } from "@/components/ui/FormField";

type StaffRole = Exclude<UserRole, "MEMBER">;

// A new staff account. Members are never created here: they come from
// membership sync. The account cannot sign in until another administrator
// approves it, and the temporary password is shown once only.
export function CreateStaffForm({ onClose }: { onClose: () => void }) {
  const { create } = useUserActions();
  const roleId = useId();
  const [created, setCreated] = useState<CreatedStaffAccount | null>(null);
  const [copied, setCopied] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const fieldErrors = create.isError ? getApiFieldErrors(create.error) : [];
  const errorFor = (f: string) =>
    fieldErrors.find((e) => e.field === f)?.message;
  const generalError =
    create.isError && fieldErrors.length === 0
      ? getApiErrorMessage(create.error)
      : null;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    try {
      const result = await create.mutateAsync({
        email: String(data.get("email") ?? "").trim(),
        fullName: String(data.get("fullName") ?? "").trim(),
        role: data.get("role") as StaffRole,
      });
      setCreated(result);
      requestAnimationFrame(() => resultRef.current?.focus());
    } catch {
      // shown on the form
    }
  }

  async function copy() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.temporaryPassword);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  if (created) {
    return (
      <div
        ref={resultRef}
        tabIndex={-1}
        role="status"
        className="rounded-2xl border border-green-200 bg-green-50 p-5 text-sm text-green-950 focus:outline-none"
      >
        <h3 className="flex items-center gap-2 text-base font-bold">
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          Account created for {created.user.fullName}
        </h3>
        <p className="mt-2">
          It is a {formatRoleLabel(created.user.role)} account, and it{" "}
          <strong>
            cannot sign in until another administrator approves it
          </strong>
          . They have been notified.
        </p>
        <p className="mt-3 font-semibold">
          Temporary password (shown only now):
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <code className="rounded-lg bg-white px-3 py-2 font-mono text-base tracking-wide text-[var(--sevs-navy)] ring-1 ring-green-200">
            {created.temporaryPassword}
          </code>
          <button
            type="button"
            onClick={copy}
            className="flex items-center gap-1.5 rounded-lg border border-green-300 bg-white px-3 py-2 font-bold text-green-900 hover:bg-green-100"
          >
            <Copy className="h-4 w-4" aria-hidden="true" />{" "}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="mt-3">
          Give it to {created.user.fullName} in person or by phone, not by email
          or chat. They must change it and set up two-factor sign-in the first
          time they sign in.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-4 rounded-lg bg-[var(--sevs-navy)] px-4 py-2 font-bold text-white hover:bg-[var(--sevs-navy-hover)]"
        >
          Done
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm"
      aria-labelledby="create-heading"
    >
      <h3
        id="create-heading"
        className="text-base font-bold text-[var(--sevs-navy)]"
      >
        Add a staff account
      </h3>
      <p className="mb-4 mt-1 text-sm text-[var(--sevs-text-muted)]">
        For officers, administrators and auditors. Members are added by
        membership sync. Another administrator must approve the account before
        it can be used.
      </p>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <FormField
          label="Full name"
          name="fullName"
          id="new-fullName"
          autoComplete="off"
          required
          error={errorFor("fullName")}
        />
        <FormField
          label="Email"
          name="email"
          id="new-email"
          type="email"
          autoComplete="off"
          required
          error={errorFor("email")}
        />
      </div>
      <div className="mb-3">
        <label
          htmlFor={roleId}
          className="mb-1 block text-xs font-bold text-[var(--sevs-navy)]"
        >
          Role
        </label>
        <select
          id={roleId}
          name="role"
          defaultValue="ELECTION_OFFICER"
          className="w-full rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2.5 text-sm sm:w-auto"
        >
          <option value="ELECTION_OFFICER">Election Officer</option>
          <option value="ELECTION_ADMINISTRATOR">Administrator</option>
          <option value="AUDITOR">Auditor</option>
        </select>
      </div>
      {generalError && (
        <p
          role="alert"
          className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {generalError}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={create.isPending}
          className="rounded-lg bg-[var(--sevs-navy)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--sevs-navy-hover)] disabled:opacity-60"
        >
          {create.isPending ? "Creating…" : "Create account"}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-[var(--sevs-border)] px-4 py-2 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
