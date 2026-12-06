"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CheckCircle2, Info, XCircle } from "lucide-react";
import type { Candidate, EligibilityCheck } from "@/types/api";
import { useCandidateEligibility } from "@/hooks/useCandidacy";
import { getApiErrorMessage } from "@/services/api/errors";

const ICON = {
  passed: { Icon: CheckCircle2, cls: "text-green-700", word: "Passed" },
  failed: { Icon: XCircle, cls: "text-red-700", word: "Failed" },
  info: { Icon: Info, cls: "text-[var(--sevs-navy)]", word: "For information" },
} as const;

interface Props {
  candidate: Candidate;
  positionName: string;
  isLoading: boolean;
  error: string | null; // the API's reason, e.g. the 409 message
  onApprove: (attestationIds: string[]) => void;
  onCancel: () => void;
}

// Approve opens this, not a blind button. What SEVS can prove from the member
// record is shown as read-only results; only what no database can answer is
// left for the officer to confirm. The API is the real gate: it refuses
// approval if a check fails or an attestation is missing.
export function CandidateReviewDialog({ candidate, positionName, isLoading, error, onApprove, onCancel }: Props) {
  const ids = { title: useId(), hint: useId() };
  const dialogRef = useRef<HTMLDivElement>(null);
  const eligibility = useCandidateEligibility(candidate.id);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const data = eligibility.data;
  const allTicked = !!data && data.attestations.every((a) => ticked.has(a.id));
  const canApprove = !!data && data.passed && allTicked && !isLoading;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLElement>("button")?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isLoading) {
        e.preventDefault();
        onCancel();
      }
      if (e.key === "Tab" && dialogRef.current) {
        const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>("input, button:not([disabled])"));
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      opener?.focus();
    };
  }, [onCancel, isLoading]);

  const toggle = (id: string) =>
    setTicked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/40" onClick={isLoading ? undefined : onCancel} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={ids.title}
        className="relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-2xl"
      >
        <h2 id={ids.title} className="text-lg font-bold text-[var(--sevs-navy)]">
          {candidate.displayName}, applying for {positionName}
        </h2>

        {eligibility.isLoading && <p role="status" className="mt-4 text-sm text-[var(--sevs-text-muted)]">Checking the member record…</p>}
        {eligibility.isError && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{getApiErrorMessage(eligibility.error)}</p>}

        {data && (
          <>
            <h3 className="mt-4 text-sm font-bold text-[var(--sevs-navy)]">Checked by SEVS from the member record</h3>
            <ul className="mt-2 space-y-2">
              {data.checks.map((c: EligibilityCheck) => {
                const { Icon, cls, word } = ICON[c.status];
                return (
                  <li key={c.id} className="flex items-start gap-2 text-sm">
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${cls}`} aria-hidden="true" />
                    <span className="text-[var(--sevs-text-body)]">
                      <span className="sr-only">{word}: </span>
                      <strong>{c.label}.</strong> {c.detail}
                    </span>
                  </li>
                );
              })}
            </ul>

            {!data.passed && (
              <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
                This application cannot be approved. Reject it with the reason, or ask the member to fix their record.
              </p>
            )}

            <fieldset className="mt-5" disabled={!data.passed}>
              <legend className="text-sm font-bold text-[var(--sevs-navy)]">Needs your confirmation</legend>
              <p className="mt-1 text-xs text-[var(--sevs-text-muted)]">
                SEVS cannot check these. Confirm only what you have actually seen; your confirmation is recorded against your name.
              </p>
              <ul className="mt-2 space-y-3">
                {data.attestations.map((a) => (
                  <li key={a.id}>
                    <label className="flex items-start gap-3 text-sm text-[var(--sevs-text-body)]">
                      <input
                        type="checkbox"
                        checked={ticked.has(a.id)}
                        onChange={() => toggle(a.id)}
                        aria-describedby={`${ids.hint}-${a.id}`}
                        className="mt-0.5 h-4 w-4 accent-[var(--sevs-navy)]"
                      />
                      <span>
                        {a.label}
                        <span id={`${ids.hint}-${a.id}`} className="block text-xs text-[var(--sevs-text-muted)]">{a.source}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          </>
        )}

        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="flex-1 rounded-lg border border-[var(--sevs-border)] py-2.5 text-sm font-bold text-[var(--sevs-text-body)] hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onApprove([...ticked])}
            disabled={!canApprove}
            aria-describedby={!canApprove && data?.passed ? `${ids.hint}-why` : undefined}
            className="flex-1 rounded-lg bg-[var(--sevs-navy)] py-2.5 text-sm font-bold text-white hover:bg-[var(--sevs-navy-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoading ? "Please wait…" : "Approve"}
          </button>
        </div>
        {!canApprove && data?.passed && (
          <p id={`${ids.hint}-why`} className="mt-2 text-xs text-[var(--sevs-text-muted)]">Approve is available once you have confirmed every item above.</p>
        )}
      </div>
    </div>
  );
}