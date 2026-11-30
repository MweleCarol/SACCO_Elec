"use client";

import { Fragment, useId, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, ChevronDown, Download, XCircle } from "lucide-react";
import clsx from "clsx";
import type { AuditFilters, AuditLogEntry } from "@/types/api";
import { useAuth } from "@/contexts/AuthContext";
import { useAuditActions, useAuditLogs, useAuditStats, useAuditTools } from "@/hooks/useAudit";
import { useElectionList } from "@/hooks/useElections";
import { actionGroup, actionLabel } from "@/lib/auditActions";
import { formatDateTime } from "@/lib/electionStatus";
import { formatRoleLabel } from "@/lib/format";
import { getApiErrorMessage } from "@/services/api/errors";
import { Topbar } from "@/components/layout/Topbar";
import { ErrorPanel, LoadingCards } from "@/components/ui/LoadState";
import { ChainCheckCard } from "@/components/auditor/ChainCheckCard";

const PAGE_SIZE = 50;
const n = (x: number) => x.toLocaleString("en-KE");
// <input type="date"> gives YYYY-MM-DD; the filter covers whole local days.
const startOfDay = (d: string) => (d ? new Date(`${d}T00:00:00`).toISOString() : undefined);
const endOfDay = (d: string) => (d ? new Date(`${d}T23:59:59.999`).toISOString() : undefined);

function showValue(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "string") return v;
  return JSON.stringify(v);
}

// The audit trail, newest first: filter by date, what happened, outcome,
// election or person; open an entry to see its details; download what is
// shown as CSV; check the whole trail for tampering. Auditors and
// administrators only. Filters can come from the address (links from the
// dashboard), e.g. ?outcome=FAILURE&action=LOGIN_FAILED.
export function AuditLogPage() {
  const { user } = useAuth();
  const params = useSearchParams();
  const allowed = !!user && (user.role === "AUDITOR" || user.role === "ELECTION_ADMINISTRATOR");
  const ids = { from: useId(), to: useId(), action: useId(), outcome: useId(), election: useId() };
  const [from, setFrom] = useState(params.get("from") ?? "");
  const [to, setTo] = useState(params.get("to") ?? "");
  const [action, setAction] = useState(params.get("action") ?? "");
  const [outcome, setOutcome] = useState<"" | "SUCCESS" | "FAILURE">((params.get("outcome") as "SUCCESS" | "FAILURE") ?? "");
  const [electionId, setElectionId] = useState(params.get("electionId") ?? "");
  const [person, setPerson] = useState<{ id: string; name: string } | null>(null);
  const [about, setAbout] = useState<{ id: string; label: string } | null>(null);
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filters: AuditFilters = useMemo(
    () => ({
      dateFrom: startOfDay(from), dateTo: endOfDay(to), action: action || undefined, outcome: outcome || undefined,
      electionId: electionId || undefined, actorId: person?.id, resourceId: about?.id,
    }),
    [from, to, action, outcome, electionId, person, about]
  );
  const logs = useAuditLogs(filters, page, PAGE_SIZE, allowed);
  const actions = useAuditActions();
  const stats = useAuditStats(14);
  const elections = useElectionList();
  const { exportCsv } = useAuditTools();
  const electionName = new Map((elections.data ?? []).map((e) => [e.id, e.name]));

  const set = (fn: () => void) => {
    fn();
    setPage(1);
    setOpenId(null);
    setNotice(null);
  };
  const active = [from, to, action, outcome, electionId, person, about].some(Boolean);

  // Action choices grouped by area, labelled in words.
  const grouped = useMemo(() => {
    const g = new Map<string, { action: string; count: number }[]>();
    for (const a of actions.data ?? []) g.set(actionGroup(a.action), [...(g.get(actionGroup(a.action)) ?? []), a]);
    return [...g.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [actions.data]);

  if (!user) return null;
  if (!allowed) {
    return (
      <>
        <Topbar title="Audit log" subtitle="" />
        <div className="p-4 sm:p-8">
          <ErrorPanel message="The audit log is for auditors and election administrators." backHref="/dashboard" backLabel="Back to dashboard" />
        </div>
      </>
    );
  }

  async function download() {
    setNotice(null);
    try {
      const r = await exportCsv.mutateAsync(filters);
      setNotice(
        r.truncated
          ? `Downloaded the newest ${n(r.rows)} entries (the limit). Narrow the dates to get the rest.`
          : `Downloaded ${n(r.rows)} entr${r.rows === 1 ? "y" : "ies"}. The download is recorded in the trail.`
      );
    } catch {
      // shown below the button
    }
  }

  const data = logs.data;
  const pg = data?.pagination;

  return (
    <>
      <Topbar title="Audit log" subtitle="Every recorded action, newest first" />
      <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-8">
        <ChainCheckCard last={stats.data?.lastVerification} />

        {/* Filters */}
        <section aria-labelledby="filters-heading" className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="filters-heading" className="text-base font-bold text-[var(--sevs-navy)]">Filter</h2>
            {active && (
              <button
                type="button"
                onClick={() =>
                  set(() => {
                    setFrom(""); setTo(""); setAction(""); setOutcome(""); setElectionId(""); setPerson(null); setAbout(null);
                  })
                }
                className="text-sm font-bold text-[var(--sevs-navy)] hover:underline"
              >
                Clear all filters
              </button>
            )}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor={ids.from} className="mb-1 block text-xs font-bold text-[var(--sevs-navy)]">From</label>
              <input id={ids.from} type="date" value={from} max={to || undefined} onChange={(e) => set(() => setFrom(e.target.value))} className="w-full rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor={ids.to} className="mb-1 block text-xs font-bold text-[var(--sevs-navy)]">To</label>
              <input id={ids.to} type="date" value={to} min={from || undefined} onChange={(e) => set(() => setTo(e.target.value))} className="w-full rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2 text-sm" />
            </div>
            <div className="lg:col-span-1">
              <label htmlFor={ids.action} className="mb-1 block text-xs font-bold text-[var(--sevs-navy)]">What happened</label>
              <select id={ids.action} value={action} onChange={(e) => set(() => setAction(e.target.value))} className="w-full rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2 text-sm">
                <option value="">Anything</option>
                {action && action.includes(",") && <option value={action}>Several actions (from the dashboard)</option>}
                {grouped.map(([group, items]) => (
                  <optgroup key={group} label={group}>
                    {items.map((a) => (
                      <option key={a.action} value={a.action}>
                        {actionLabel(a.action)} ({n(a.count)})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={ids.outcome} className="mb-1 block text-xs font-bold text-[var(--sevs-navy)]">Result</label>
              <select id={ids.outcome} value={outcome} onChange={(e) => set(() => setOutcome(e.target.value as "" | "SUCCESS" | "FAILURE"))} className="w-full rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2 text-sm">
                <option value="">Any</option>
                <option value="SUCCESS">Succeeded</option>
                <option value="FAILURE">Failed or refused</option>
              </select>
            </div>
            <div>
              <label htmlFor={ids.election} className="mb-1 block text-xs font-bold text-[var(--sevs-navy)]">Election</label>
              <select id={ids.election} value={electionId} onChange={(e) => set(() => setElectionId(e.target.value))} className="w-full rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2 text-sm">
                <option value="">Any</option>
                {(elections.data ?? []).map((e) => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </select>
            </div>
          </div>
          {(person || about) && (
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              {person && (
                <button type="button" onClick={() => set(() => setPerson(null))} className="inline-flex items-center gap-1 rounded-full bg-[var(--sevs-navy)]/10 px-3 py-1 font-semibold text-[var(--sevs-navy)] hover:bg-[var(--sevs-navy)]/15">
                  Only {person.name} <XCircle className="h-4 w-4" aria-hidden="true" /><span className="sr-only">(remove this filter)</span>
                </button>
              )}
              {about && (
                <button type="button" onClick={() => set(() => setAbout(null))} className="inline-flex items-center gap-1 rounded-full bg-[var(--sevs-navy)]/10 px-3 py-1 font-semibold text-[var(--sevs-navy)] hover:bg-[var(--sevs-navy)]/15">
                  Only about {about.label} <XCircle className="h-4 w-4" aria-hidden="true" /><span className="sr-only">(remove this filter)</span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* Results */}
        <section aria-labelledby="entries-heading">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
            <h2 id="entries-heading" className="text-sm font-bold uppercase tracking-wide text-[var(--sevs-text-muted)]">
              Entries {pg && <span className="font-normal">({n(pg.totalCount)})</span>}
              {logs.isFetching && !logs.isLoading && <span className="ml-2 font-normal normal-case">Updating…</span>}
            </h2>
            <button
              type="button"
              onClick={download}
              disabled={exportCsv.isPending || !pg?.totalCount}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50 disabled:opacity-60"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {exportCsv.isPending ? "Preparing…" : "Download CSV"}
            </button>
          </div>
          <div aria-live="polite">
            {notice && (
              <p className="mb-3 flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-2 text-sm text-green-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {notice}
              </p>
            )}
          </div>
          {exportCsv.isError && <p role="alert" className="mb-3 text-sm text-red-800">{getApiErrorMessage(exportCsv.error)}</p>}

          {logs.isLoading && <LoadingCards count={3} label="Loading the audit log…" />}
          {logs.isError && <ErrorPanel message={getApiErrorMessage(logs.error)} onRetry={() => logs.refetch()} />}
          {data && data.logs.length === 0 && (
            <p className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 text-sm text-[var(--sevs-text-body)]">
              {active ? "No entries match these filters." : "Nothing has been recorded yet."}
            </p>
          )}

          {data && data.logs.length > 0 && (
            <div tabIndex={0} role="region" aria-label="Audit entries" className="overflow-x-auto rounded-2xl border border-[var(--sevs-border)] bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-[var(--sevs-navy)]/30">
              <table className="w-full min-w-[44rem] text-left text-sm">
                <caption className="sr-only">Audit entries, newest first</caption>
                <thead className="bg-[var(--sevs-bg)] text-xs uppercase tracking-wide text-[var(--sevs-text-muted)]">
                  <tr>
                    <th scope="col" className="px-4 py-2">When</th>
                    <th scope="col" className="px-4 py-2">Who</th>
                    <th scope="col" className="px-4 py-2">What happened</th>
                    <th scope="col" className="px-4 py-2">Result</th>
                    <th scope="col" className="px-4 py-2"><span className="sr-only">Details</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sevs-border)]">
                  {data.logs.map((l) => (
                    <EntryRows
                      key={l.id}
                      log={l}
                      open={openId === l.id}
                      onToggle={() => setOpenId((id) => (id === l.id ? null : l.id))}
                      electionName={l.electionId ? electionName.get(l.electionId) : undefined}
                      onPerson={(p) => set(() => setPerson(p))}
                      onAbout={(a) => set(() => setAbout(a))}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pg && pg.totalPages > 1 && (
            <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3 text-sm">
              <button type="button" onClick={() => setPage((p) => p - 1)} disabled={page <= 1} className="rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2 font-bold text-[var(--sevs-navy)] hover:bg-gray-50 disabled:opacity-50">
                Newer
              </button>
              <span className="text-[var(--sevs-text-muted)]">Page {pg.page} of {n(pg.totalPages)}</span>
              <button type="button" onClick={() => setPage((p) => p + 1)} disabled={page >= pg.totalPages} className="rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2 font-bold text-[var(--sevs-navy)] hover:bg-gray-50 disabled:opacity-50">
                Older
              </button>
            </nav>
          )}
        </section>
      </div>
    </>
  );
}

function EntryRows({
  log: l, open, onToggle, electionName, onPerson, onAbout,
}: {
  log: AuditLogEntry;
  open: boolean;
  onToggle: () => void;
  electionName?: string;
  onPerson: (p: { id: string; name: string }) => void;
  onAbout: (a: { id: string; label: string }) => void;
}) {
  const detailsId = `entry-${l.id}`;
  const failed = l.outcome === "FAILURE";
  const meta = l.metadata && typeof l.metadata === "object" ? Object.entries(l.metadata) : [];
  return (
    <Fragment>
      <tr className={clsx(failed && "bg-red-50/40")}>
        <td className="whitespace-nowrap px-4 py-2.5 text-[var(--sevs-text-body)]">{formatDateTime(l.createdAt)}</td>
        <td className="px-4 py-2.5">
          {l.actor ? (
            <>
              <span className="font-semibold text-[var(--sevs-navy)]">{l.actor.fullName}</span>
              <span className="block text-xs text-[var(--sevs-text-muted)]">{formatRoleLabel(l.actor.role)}</span>
            </>
          ) : (
            <span className="text-[var(--sevs-text-muted)]">System</span>
          )}
        </td>
        <td className="px-4 py-2.5">
          <span className="text-[var(--sevs-text-body)]">{actionLabel(l.action)}</span>
          <span className="block font-mono text-xs text-[var(--sevs-text-muted)]">
            {l.action}
            {electionName ? ` · ${electionName}` : ""}
          </span>
        </td>
        <td className="px-4 py-2.5">
          {failed ? (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-red-800">
              <XCircle className="h-4 w-4" aria-hidden="true" /> Failed
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-green-800">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Succeeded
            </span>
          )}
        </td>
        <td className="px-4 py-2.5 text-right">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls={detailsId}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50"
          >
            Details<span className="sr-only"> for {actionLabel(l.action)}, {formatDateTime(l.createdAt)}</span>
            <ChevronDown className={clsx("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
          </button>
        </td>
      </tr>
      {open && (
        <tr id={detailsId} className="bg-[var(--sevs-bg)]">
          <td colSpan={5} className="px-4 py-3">
            <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
              {meta.length === 0 && (
                <>
                  <dt className="font-semibold text-[var(--sevs-navy)]">Details</dt>
                  <dd className="text-[var(--sevs-text-muted)]">None recorded.</dd>
                </>
              )}
              {meta.map(([k, v]) => (
                <Fragment key={k}>
                  <dt className="font-semibold text-[var(--sevs-navy)]">{k}</dt>
                  <dd className="break-all font-mono text-xs leading-5 text-[var(--sevs-text-body)]">{showValue(v)}</dd>
                </Fragment>
              ))}
              {l.resourceType && (
                <>
                  <dt className="font-semibold text-[var(--sevs-navy)]">About</dt>
                  <dd className="break-all font-mono text-xs leading-5 text-[var(--sevs-text-body)]">{l.resourceType} {l.resourceId ?? ""}</dd>
                </>
              )}
              <dt className="font-semibold text-[var(--sevs-navy)]">Entry</dt>
              <dd className="break-all font-mono text-xs leading-5 text-[var(--sevs-text-body)]">{l.id} · {new Date(l.createdAt).toISOString()}</dd>
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              {l.actor && l.actorId && (
                <button type="button" onClick={() => onPerson({ id: l.actorId!, name: l.actor!.fullName })} className="rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-1.5 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50">
                  Everything by {l.actor.fullName}
                </button>
              )}
              {l.resourceId && (
                <button
                  type="button"
                  onClick={() => onAbout({ id: l.resourceId!, label: electionName && l.resourceId === l.electionId ? electionName : `this ${(l.resourceType ?? "item").toLowerCase()}` })}
                  className="rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-1.5 text-sm font-bold text-[var(--sevs-navy)] hover:bg-gray-50"
                >
                  Everything about {electionName && l.resourceId === l.electionId ? electionName : `this ${(l.resourceType ?? "item").toLowerCase()}`}
                </button>
              )}
            </div>
          </td>
        </tr>
      )}
    </Fragment>
  );
}