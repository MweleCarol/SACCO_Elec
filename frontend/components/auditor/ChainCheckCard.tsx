"use client";

import { ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import type { AuditStats } from "@/types/api";
import { useAuditTools } from "@/hooks/useAudit";
import { formatDateTime } from "@/lib/electionStatus";
import { getApiErrorMessage } from "@/services/api/errors";

const REASON: Record<"HASH_MISMATCH" | "LINK_MISMATCH", string> = {
  HASH_MISMATCH: "This entry was changed after it was written.",
  LINK_MISMATCH: "The entry before this one was removed, or one was inserted.",
};
const n = (x: number) => x.toLocaleString("en-KE");

// Tamper check for the audit trail. Every entry carries a hash of its own
// contents and of the entry before it, so changing, removing or inserting an
// entry breaks the chain. "Check now" recomputes every hash on the server;
// the check is itself recorded, which is how the last result is shown here.
export function ChainCheckCard({
  last,
}: {
  last: AuditStats["lastVerification"] | undefined;
}) {
  const { verify } = useAuditTools();
  const result = verify.data;
  const intact = result ? result.intact : last?.intact;
  const Icon =
    intact === undefined ? ShieldQuestion : intact ? ShieldCheck : ShieldAlert;

  return (
    <section
      aria-labelledby="chain-heading"
      className={
        "rounded-2xl border p-5 shadow-sm " +
        (intact === false
          ? "border-red-300 bg-red-50"
          : intact
            ? "border-green-200 bg-white"
            : "border-[var(--sevs-border)] bg-white")
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl " +
              (intact === false
                ? "bg-red-100 text-red-800"
                : intact
                  ? "bg-green-50 text-green-800"
                  : "bg-gray-100 text-gray-700")
            }
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              id="chain-heading"
              className="text-base font-bold text-[var(--sevs-navy)]"
            >
              Tamper check
            </h2>
            <div
              aria-live="polite"
              className="text-sm text-[var(--sevs-text-body)]"
            >
              {result ? (
                result.intact ? (
                  <p>
                    <strong className="text-green-900">
                      No changes found.
                    </strong>{" "}
                    All {n(result.recordsChecked)} entries match their hashes,
                    just now.
                  </p>
                ) : (
                  <p>
                    <strong className="text-red-900">
                      The trail has been altered.
                    </strong>{" "}
                    {result.breaks.length} problem
                    {result.breaks.length === 1 ? "" : "s"} in{" "}
                    {n(result.recordsChecked)} entries.
                  </p>
                )
              ) : last ? (
                <p>
                  Last checked {formatDateTime(last.at)}
                  {last.by ? ` by ${last.by}` : ""}:{" "}
                  {last.intact ? (
                    <strong className="text-green-900">
                      no changes found in {n(last.recordsChecked)} entries.
                    </strong>
                  ) : (
                    <strong className="text-red-900">
                      {last.breaks} problem{last.breaks === 1 ? "" : "s"} found.
                    </strong>
                  )}
                </p>
              ) : (
                <p>The trail has not been checked yet.</p>
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--sevs-text-body)]">
              Each entry is linked to the one before it by a hash, so any edit,
              deletion or insertion shows up here.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => verify.mutate()}
          disabled={verify.isPending}
          className="rounded-lg bg-[var(--sevs-navy)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--sevs-navy-hover)] disabled:opacity-60"
        >
          {verify.isPending ? "Checking every entry…" : "Check now"}
        </button>
      </div>

      {verify.isError && (
        <p role="alert" className="mt-3 text-sm text-red-800">
          {getApiErrorMessage(verify.error)}
        </p>
      )}

      {result && !result.intact && (
        <ul className="mt-4 space-y-2 border-t border-red-200 pt-3 text-sm text-red-950">
          {result.breaks.slice(0, 20).map((b) => (
            <li key={`${b.auditLogId}-${b.reason}`}>
              <strong>{formatDateTime(b.createdAt)}</strong>: {REASON[b.reason]}{" "}
              <span className="font-mono text-xs">(entry {b.auditLogId})</span>
            </li>
          ))}
          {result.breaks.length > 20 && (
            <li>…and {result.breaks.length - 20} more.</li>
          )}
          <li className="pt-1 text-xs">
            Report this to the SACCO board. The entries themselves cannot be
            repaired from SEVS; the database backup is the reference.
          </li>
        </ul>
      )}
    </section>
  );
}
