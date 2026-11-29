"use client";

import { useId, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileUp,
  Info,
} from "lucide-react";
import clsx from "clsx";
import type { SyncResult, SyncRow } from "@/types/api";
import { useAuth } from "@/contexts/AuthContext";
import {
  usePreviewSync,
  useRunSync,
  useSyncRuns,
} from "@/hooks/useMembershipSync";
import {
  readMemberCsv,
  TEMPLATE_CSV,
  MAX_RECORDS,
  type ParsedFile,
} from "@/lib/memberCsv";
import { formatDateTime } from "@/lib/electionStatus";
import { getApiErrorMessage } from "@/services/api/errors";
import { Topbar } from "@/components/layout/Topbar";
import { ErrorPanel, LoadingCards } from "@/components/ui/LoadState";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

const FIELD_LABEL: Record<string, string> = {
  fullName: "name",
  nationalId: "national ID",
  branch: "branch",
  membershipStatus: "membership status",
};
const OUTCOME: Record<
  SyncRow["outcome"],
  { label: string; className: string }
> = {
  created: {
    label: "New member",
    className: "bg-blue-50 text-blue-800 ring-blue-600/20",
  },
  updated: {
    label: "Changes",
    className: "bg-violet-50 text-violet-800 ring-violet-600/20",
  },
  unchanged: {
    label: "No change",
    className: "bg-gray-100 text-gray-700 ring-gray-500/20",
  },
  failed: {
    label: "Problem",
    className: "bg-red-50 text-red-800 ring-red-600/20",
  },
};
type Filter = "attention" | "all" | SyncRow["outcome"];
const PAGE = 100;
const n = (x: number) => x.toLocaleString("en-KE");

// Importing members from the SACCO's export: choose the CSV, check a preview
// of what will change (nothing is saved yet), then import. Earlier runs are
// listed underneath. Election administrators only.
export function MembershipSyncPage() {
  const { user } = useAuth();
  const fileId = useId();
  const filterId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedFile | null>(null);
  const [result, setResult] = useState<SyncResult | null>(null);
  const [filter, setFilter] = useState<Filter>("attention");
  const [shown, setShown] = useState(PAGE);
  const [confirming, setConfirming] = useState(false);
  const preview = usePreviewSync();
  const runSync = useRunSync();
  const runs = useSyncRuns();

  if (!user) return null;
  if (user.role !== "ELECTION_ADMINISTRATOR") {
    return (
      <>
        <Topbar title="Membership sync" subtitle="" />
        <div className="p-4 sm:p-8">
          <ErrorPanel
            message="Only election administrators can import members."
            backHref="/dashboard"
            backLabel="Back to dashboard"
          />
        </div>
      </>
    );
  }

  function reset() {
    setFileName(null);
    setParsed(null);
    setResult(null);
    preview.reset();
    runSync.reset();
    setFilter("attention");
    setShown(PAGE);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function onFile(file: File | undefined) {
    setResult(null);
    runSync.reset();
    preview.reset();
    if (!file) return;
    setFileName(file.name);
    const p = readMemberCsv(await file.text());
    setParsed(p);
    setShown(PAGE);
    if (!p.fatal && p.records.length) preview.mutate(p.records);
  }

  async function doImport() {
    if (!parsed) return;
    try {
      const r = await runSync.mutateAsync(parsed.records);
      setResult(r);
      setConfirming(false);
    } catch {
      setConfirming(false);
    }
  }

  function downloadTemplate() {
    const url = URL.createObjectURL(
      new Blob([TEMPLATE_CSV], { type: "text/csv" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "sevs-members-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const p = preview.data;
  const rows = p?.rows ?? [];
  const withLine = rows.map((r, i) => ({ ...r, line: parsed?.lines[i] ?? 0 }));
  const visible = withLine.filter((r) =>
    filter === "all"
      ? true
      : filter === "attention"
        ? r.outcome === "created" ||
          r.outcome === "updated" ||
          r.outcome === "failed"
        : r.outcome === filter,
  );
  const fileProblems = parsed?.problems ?? [];
  const toSave = p ? p.recordsCreated + p.recordsUpdated : 0;

  return (
    <>
      <Topbar
        title="Membership sync"
        subtitle="Import members from the SACCO's export"
      />
      <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-8">
        <section
          aria-labelledby="how-heading"
          className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 text-sm text-[var(--sevs-text-body)] shadow-sm"
        >
          <h2
            id="how-heading"
            className="flex items-center gap-2 text-base font-bold text-[var(--sevs-navy)]"
          >
            <Info className="h-4 w-4" aria-hidden="true" /> How it works
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              New membership numbers become members who can then register their
              own login.
            </li>
            <li>
              For existing members, the name, branch, national ID and membership
              status are updated from the file.
            </li>
            <li>
              Email, password and account status are never changed by a sync.
              Only members whose status is <strong>ACTIVE</strong> can vote.
            </li>
            <li>
              You see a preview first. Nothing is saved until you choose{" "}
              <strong>Import</strong>.
            </li>
          </ul>
        </section>

        {/* 1. Choose the file */}
        <section
          aria-labelledby="file-heading"
          className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm"
        >
          <h2
            id="file-heading"
            className="text-base font-bold text-[var(--sevs-navy)]"
          >
            1. Choose the export file
          </h2>
          <p className="mt-1 text-sm text-[var(--sevs-text-muted)]">
            A CSV file with a header line. Required columns: membershipNumber,
            fullName, branch. Optional: email, nationalId, membershipStatus. Up
            to {n(MAX_RECORDS)} members per file.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label
              htmlFor={fileId}
              className="flex cursor-pointer items-center gap-2 rounded-lg bg-[var(--sevs-navy)] px-4 py-2 text-sm font-bold text-white focus-within:ring-2 focus-within:ring-[var(--sevs-navy)]/40 hover:bg-[var(--sevs-navy-hover)]"
            >
              <FileUp className="h-4 w-4" aria-hidden="true" />
              {fileName ? "Choose a different file" : "Choose CSV file"}
              <input
                ref={inputRef}
                id={fileId}
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => void onFile(e.target.files?.[0])}
              />
            </label>
            <button
              type="button"
              onClick={downloadTemplate}
              className="flex items-center gap-2 rounded-lg border border-[var(--sevs-border)] px-4 py-2 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" /> Download
              template
            </button>
            {fileName && (
              <span className="break-all text-sm text-[var(--sevs-text-body)]">
                Selected: <strong>{fileName}</strong>
              </span>
            )}
          </div>
          {parsed?.fatal && (
            <p
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />{" "}
              {parsed.fatal}
            </p>
          )}
        </section>

        {/* 2. Preview */}
        <div aria-live="polite">
          {preview.isPending && (
            <LoadingCards count={1} label="Checking every record…" />
          )}
          {preview.isError && (
            <ErrorPanel message={getApiErrorMessage(preview.error)} />
          )}
        </div>

        {p && !result && (
          <section
            aria-labelledby="preview-heading"
            className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm"
          >
            <h2
              id="preview-heading"
              className="text-base font-bold text-[var(--sevs-navy)]"
            >
              2. Check the preview
            </h2>
            <p className="mt-1 text-sm text-[var(--sevs-text-muted)]">
              Nothing has been saved yet.
            </p>

            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Count label="New members" value={p.recordsCreated} />
              <Count label="With changes" value={p.recordsUpdated} />
              <Count label="No change" value={p.recordsUnchanged} />
              <Count
                label="Problems"
                value={p.recordsFailed + fileProblems.length}
                warn
              />
            </dl>

            {fileProblems.length > 0 && (
              <details
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
                open={fileProblems.length <= 5}
              >
                <summary className="cursor-pointer font-bold">
                  {n(fileProblems.length)} row
                  {fileProblems.length === 1 ? "" : "s"} in the file could not
                  be read and will be skipped
                </summary>
                <ul className="mt-2 space-y-0.5">
                  {fileProblems.slice(0, 50).map((pr) => (
                    <li key={pr.line}>
                      Row {pr.line}: {pr.message}
                    </li>
                  ))}
                  {fileProblems.length > 50 && (
                    <li>…and {n(fileProblems.length - 50)} more.</li>
                  )}
                </ul>
              </details>
            )}

            <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <label
                  htmlFor={filterId}
                  className="mb-1 block text-xs font-bold text-[var(--sevs-navy)]"
                >
                  Show
                </label>
                <select
                  id={filterId}
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value as Filter);
                    setShown(PAGE);
                  }}
                  className="rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2 text-sm"
                >
                  <option value="attention">New, changed and problems</option>
                  <option value="all">All records</option>
                  <option value="created">New members</option>
                  <option value="updated">With changes</option>
                  <option value="unchanged">No change</option>
                  <option value="failed">Problems</option>
                </select>
              </div>
              <p className="text-sm text-[var(--sevs-text-muted)]">
                Showing {n(Math.min(shown, visible.length))} of{" "}
                {n(visible.length)}
              </p>
            </div>

            {visible.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--sevs-text-body)]">
                Nothing to show for this choice.
              </p>
            ) : (
              // Scrolls sideways on small screens, so it can take keyboard focus.
              <div
                tabIndex={0}
                role="region"
                aria-label="Preview of each record"
                className="mt-3 overflow-x-auto rounded-lg border border-[var(--sevs-border)] focus:outline-none focus:ring-2 focus:ring-[var(--sevs-navy)]/30"
              >
                <table className="w-full min-w-[36rem] text-left text-sm">
                  <caption className="sr-only">
                    What the import will do to each record
                  </caption>
                  <thead className="bg-[var(--sevs-bg)] text-xs uppercase tracking-wide text-[var(--sevs-text-muted)]">
                    <tr>
                      <th scope="col" className="px-3 py-2">
                        Row
                      </th>
                      <th scope="col" className="px-3 py-2">
                        Membership no.
                      </th>
                      <th scope="col" className="px-3 py-2">
                        Name
                      </th>
                      <th scope="col" className="px-3 py-2">
                        Result
                      </th>
                      <th scope="col" className="px-3 py-2">
                        Details
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sevs-border)]">
                    {visible.slice(0, shown).map((r, i) => (
                      <tr key={`${r.line}-${i}`}>
                        <td className="px-3 py-2 text-[var(--sevs-text-muted)]">
                          {r.line}
                        </td>
                        <td className="px-3 py-2 font-mono text-[var(--sevs-text-body)]">
                          {r.membershipNumber}
                        </td>
                        <td className="px-3 py-2 text-[var(--sevs-text-body)]">
                          {r.fullName}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={clsx(
                              "inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset",
                              OUTCOME[r.outcome].className,
                            )}
                          >
                            {OUTCOME[r.outcome].label}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-[var(--sevs-text-body)]">
                          {r.outcome === "updated" &&
                            r.changes &&
                            `New ${r.changes.map((c) => FIELD_LABEL[c] ?? c).join(", ")}`}
                          {r.outcome === "failed" && r.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {visible.length > shown && (
              <button
                type="button"
                onClick={() => setShown((s) => s + PAGE)}
                className="mt-3 rounded-lg border border-[var(--sevs-border)] px-3 py-2 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50"
              >
                Show {n(Math.min(PAGE, visible.length - shown))} more
              </button>
            )}

            <div className="mt-6 flex flex-wrap gap-2 border-t border-[var(--sevs-border)] pt-4">
              <button
                type="button"
                onClick={() => setConfirming(true)}
                disabled={toSave === 0}
                className="rounded-lg bg-[var(--sevs-navy)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--sevs-navy-hover)] disabled:opacity-60"
              >
                {toSave === 0
                  ? "Nothing to import"
                  : `Import (${n(toSave)} to save)`}
              </button>
              <button
                type="button"
                onClick={reset}
                className="rounded-lg border border-[var(--sevs-border)] px-4 py-2 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
            {runSync.isError && (
              <p role="alert" className="mt-3 text-sm text-red-800">
                {getApiErrorMessage(runSync.error)}
              </p>
            )}
          </section>
        )}

        {/* 3. Done */}
        {result && (
          <section
            aria-labelledby="done-heading"
            role="status"
            className="rounded-2xl border border-green-200 bg-green-50 p-5 text-sm text-green-950"
          >
            <h2
              id="done-heading"
              className="flex items-center gap-2 text-base font-bold"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Import
              finished
            </h2>
            <p className="mt-2">
              {n(result.recordsCreated)} new member
              {result.recordsCreated === 1 ? "" : "s"} added,{" "}
              {n(result.recordsUpdated)} updated, {n(result.recordsUnchanged)}{" "}
              unchanged
              {result.recordsFailed + fileProblems.length > 0 && (
                <>
                  , {n(result.recordsFailed + fileProblems.length)} skipped
                  because of problems
                </>
              )}
              . New members can now register with their membership number.
            </p>
            {result.errors.length > 0 && (
              <ul className="mt-2 list-disc pl-5">
                {result.errors.slice(0, 20).map((e, i) => (
                  <li key={i}>
                    {e.membershipNumber}: {e.reason}
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={reset}
              className="mt-4 rounded-lg bg-[var(--sevs-navy)] px-4 py-2 font-bold text-white hover:bg-[var(--sevs-navy-hover)]"
            >
              Import another file
            </button>
          </section>
        )}

        {/* History */}
        <section aria-labelledby="history-heading">
          <h2
            id="history-heading"
            className="mb-2 text-sm font-bold uppercase tracking-wide text-[var(--sevs-text-muted)]"
          >
            Earlier imports
          </h2>
          {runs.isLoading && (
            <LoadingCards count={2} label="Loading earlier imports…" />
          )}
          {runs.isError && (
            <ErrorPanel
              message={getApiErrorMessage(runs.error)}
              onRetry={() => runs.refetch()}
            />
          )}
          {runs.data && runs.data.length === 0 && (
            <p className="text-sm text-[var(--sevs-text-body)]">
              No imports yet.
            </p>
          )}
          {runs.data && runs.data.length > 0 && (
            <ul className="divide-y divide-[var(--sevs-border)] rounded-2xl border border-[var(--sevs-border)] bg-white shadow-sm">
              {runs.data.map((run) => (
                <li key={run.id} className="px-4 py-3 text-sm">
                  <p className="font-semibold text-[var(--sevs-navy)]">
                    {formatDateTime(run.ranAt)}{" "}
                    <span className="font-normal text-[var(--sevs-text-muted)]">
                      by {run.ranBy ?? "an administrator"}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[var(--sevs-text-body)]">
                    {n(run.recordsProcessed)} records: {n(run.recordsCreated)}{" "}
                    new, {n(run.recordsUpdated)} updated
                    {run.recordsUnchanged !== null && (
                      <>, {n(run.recordsUnchanged)} unchanged</>
                    )}
                    {run.recordsFailed > 0 && (
                      <span className="font-semibold text-red-800">
                        , {n(run.recordsFailed)} with problems
                      </span>
                    )}
                  </p>
                  {run.errors.length > 0 && (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs font-bold text-[var(--sevs-navy)]">
                        See the problems
                      </summary>
                      <ul className="mt-1 list-disc pl-5 text-xs text-[var(--sevs-text-body)]">
                        {run.errors.slice(0, 20).map((e, i) => (
                          <li key={i}>
                            {e.membershipNumber}: {e.reason}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {confirming && p && (
        <ConfirmDialog
          title="Import these members?"
          message={`${n(p.recordsCreated)} new member${p.recordsCreated === 1 ? "" : "s"} will be added and ${n(p.recordsUpdated)} updated.${
            p.recordsFailed + fileProblems.length > 0
              ? ` ${n(p.recordsFailed + fileProblems.length)} with problems will be skipped.`
              : ""
          } Status changes take effect at once: members who are no longer ACTIVE cannot vote.`}
          confirmLabel="Import"
          isLoading={runSync.isPending}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void doImport()}
        />
      )}
    </>
  );
}

function Count({
  label,
  value,
  warn = false,
}: {
  label: string;
  value: number;
  warn?: boolean;
}) {
  return (
    <div
      className={clsx(
        "rounded-xl border px-3 py-2",
        warn && value > 0
          ? "border-red-200 bg-red-50"
          : "border-[var(--sevs-border)] bg-[var(--sevs-bg)]",
      )}
    >
      <dt
        className={clsx(
          "text-xs font-semibold",
          warn && value > 0 ? "text-red-900" : "text-[var(--sevs-text-muted)]",
        )}
      >
        {label}
      </dt>
      <dd
        className={clsx(
          "text-2xl font-extrabold",
          warn && value > 0 ? "text-red-800" : "text-[var(--sevs-navy)]",
        )}
      >
        {n(value)}
      </dd>
    </div>
  );
}
