import { prisma } from "../../config/prisma";
import { AuditOutcome, Prisma } from "@prisma/client";
import { computeAuditHash, AUDIT_GENESIS_HASH } from "../../shared/utils/hash";
import { logger } from "../../config/logger";
import { env } from "../../config/env";
import {
  toAuditLogDto,
  AuditLogDto,
  AuditStatsDto,
  ChainVerificationResult,
} from "./audit.dto";
import { ExportAuditLogsQuery, ListAuditLogsQuery } from "./audit.schema";
import * as auditRepository from "./audit.repository";
import { NotFoundError } from "../../shared/errors/NotFoundError";

export interface WriteAuditLogInput {
  actorId: string | null;
  action: string;
  resourceType?: string;
  resourceId?: string;
  electionId?: string;
  outcome: AuditOutcome;
  // NEVER pass passwords, tokens, TOTP secrets, encryption keys, or ballot
  // contents here. This function does not redact anything.
  metadata?: Record<string, unknown>;
}

// Arbitrary constant naming the audit chain's advisory lock. Every writer takes
// it, so entries are appended one at a time and the chain cannot fork.
const AUDIT_CHAIN_LOCK_KEY = 7265001;

async function appendEntry(
  tx: Prisma.TransactionClient,
  input: WriteAuditLogInput,
): Promise<void> {
  // Transaction-scoped lock: released on commit or rollback, and re-entrant.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUDIT_CHAIN_LOCK_KEY}::bigint)`;

  const last = await tx.auditLog.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { currentHash: true, createdAt: true },
  });

  const previousHash = last?.currentHash ?? AUDIT_GENESIS_HASH;

  // Strictly increasing timestamps keep write order unambiguous for chain
  // verification, even when two entries land in the same millisecond.
  let createdAt = new Date();
  if (last && createdAt.getTime() <= last.createdAt.getTime()) {
    createdAt = new Date(last.createdAt.getTime() + 1);
  }

  const currentHash = computeAuditHash({
    actorId: input.actorId,
    action: input.action,
    resourceType: input.resourceType ?? null,
    resourceId: input.resourceId ?? null,
    electionId: input.electionId ?? null,
    outcome: input.outcome,
    metadata: input.metadata ?? null,
    createdAt: createdAt.toISOString(),
    previousHash,
  });

  await tx.auditLog.create({
    data: {
      actorId: input.actorId,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      electionId: input.electionId,
      outcome: input.outcome,
      metadata: input.metadata as never,
      previousHash,
      currentHash,
      createdAt,
    },
  });
}

// BEST-EFFORT: for ordinary actions. A failed audit write is logged loudly but
// never undoes the action that triggered it. Do NOT call this from inside a
// transaction: it would wait on the lock that transaction holds.
export async function writeAuditLog(input: WriteAuditLogInput): Promise<void> {
  try {
    await prisma.$transaction((tx) => appendEntry(tx, input));
  } catch (err) {
    logger.error("Audit log write failed", {
      action: input.action,
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

// FAIL-CLOSED: for high-risk actions. Runs inside the caller's transaction and
// throws on failure, so the action cannot commit without its audit record.
export async function writeAuditLogInTransaction(
  tx: Prisma.TransactionClient,
  input: WriteAuditLogInput,
): Promise<void> {
  await appendEntry(tx, input);
}

export async function getById(id: string): Promise<AuditLogDto> {
  const log = await auditRepository.findById(id);
  if (!log) throw new NotFoundError("Audit log entry");
  return toAuditLogDto(log);
}

export async function listLogs(query: ListAuditLogsQuery) {
  const [logs, totalCount] = await auditRepository.listLogs(query);
  return {
    logs: logs.map(toAuditLogDto),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      totalCount,
      totalPages: Math.ceil(totalCount / query.pageSize),
    },
  };
}

// Failed password and MFA attempts for one account, used by the login lockout.
export function countRecentFailedAuthAttempts(
  userId: string,
  since: Date,
): Promise<number> {
  return auditRepository.countByActorAndActions(
    userId,
    ["LOGIN_FAILED", "MFA_VERIFICATION_FAILED"],
    since,
  );
}

const VERIFY_BATCH_SIZE = 1000;

// Walks the chain in write order, one batch at a time, recomputing each row's
// hash from its own fields and the PREVIOUS row's stored hash. A single
// corrupted row is reported as one break, not as a cascade.
export async function verifyChain(
  dateFrom?: Date,
  dateTo?: Date,
): Promise<ChainVerificationResult> {
  const breaks: ChainVerificationResult["breaks"] = [];
  let recordsChecked = 0;
  let after: { createdAt: Date; id: string } | undefined;
  let expectedPreviousHash: string | undefined;

  for (;;) {
    const batch = await auditRepository.listVerificationBatch({
      dateFrom,
      dateTo,
      after,
      take: VERIFY_BATCH_SIZE,
    });
    if (batch.length === 0) break;

    for (const log of batch) {
      if (expectedPreviousHash === undefined) {
        // A full walk must start at the genesis hash. A walk limited by a start
        // date begins wherever its range begins, so it trusts its first row.
        expectedPreviousHash = dateFrom ? log.previousHash : AUDIT_GENESIS_HASH;
      }

      if (log.previousHash !== expectedPreviousHash) {
        breaks.push({
          auditLogId: log.id,
          reason: "LINK_MISMATCH",
          createdAt: log.createdAt,
        });
      }

      const recomputed = computeAuditHash({
        actorId: log.actorId,
        action: log.action,
        resourceType: log.resourceType,
        resourceId: log.resourceId,
        electionId: log.electionId,
        outcome: log.outcome,
        metadata: log.metadata,
        createdAt: log.createdAt.toISOString(),
        previousHash: log.previousHash,
      });

      if (recomputed !== log.currentHash) {
        breaks.push({
          auditLogId: log.id,
          reason: "HASH_MISMATCH",
          createdAt: log.createdAt,
        });
      }

      expectedPreviousHash = log.currentHash;
    }

    recordsChecked += batch.length;
    const last = batch[batch.length - 1];
    after = { createdAt: last.createdAt, id: last.id };
    if (batch.length < VERIFY_BATCH_SIZE) break;
  }

  return { recordsChecked, intact: breaks.length === 0, breaks };
}

// A check run by a person is itself recorded, so the dashboard can show when
// the chain was last verified and by whom, without re-checking every visit.
export async function verifyChainAndRecord(
  actorId: string,
  dateFrom?: Date,
  dateTo?: Date,
): Promise<ChainVerificationResult> {
  const result = await verifyChain(dateFrom, dateTo);
  await writeAuditLog({
    actorId,
    action: "AUDIT_CHAIN_VERIFIED",
    outcome: result.intact ? "SUCCESS" : "FAILURE",
    metadata: {
      recordsChecked: result.recordsChecked,
      intact: result.intact,
      breaks: result.breaks.length,
      ...(dateFrom ? { dateFrom: dateFrom.toISOString() } : {}),
      ...(dateTo ? { dateTo: dateTo.toISOString() } : {}),
    },
  });
  return result;
}

export async function listActions(): Promise<
  { action: string; count: number }[]
> {
  const rows = await auditRepository.countByAction();
  return rows.map((r) => ({ action: r.action, count: r._count._all }));
}

// Activity per day for the last `days` days (today included), in the
// governance time zone, with every day present even when nothing happened.
export async function getStats(days: number): Promise<AuditStatsDto> {
  const dayKey = (d: Date) =>
    d.toLocaleDateString("en-CA", { timeZone: env.GOVERNANCE_TIMEZONE }); // YYYY-MM-DD
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--)
    keys.push(dayKey(new Date(Date.now() - i * 86_400_000)));
  // Start a day early, then keep only the days asked for.
  const rows = await auditRepository.countPerDay(
    new Date(Date.now() - days * 86_400_000),
    env.GOVERNANCE_TIMEZONE,
  );
  const byDay = new Map(
    keys.map((k) => [k, { date: k, success: 0, failure: 0 }]),
  );
  for (const r of rows) {
    const d = byDay.get(r.day);
    if (d)
      d[r.outcome === "SUCCESS" ? "success" : "failure"] += Number(r.count);
  }
  const list = [...byDay.values()];
  const last = await auditRepository.findLastVerification();
  const m = (last?.metadata ?? {}) as Record<string, unknown>;
  return {
    days: list,
    total: list.reduce((s, d) => s + d.success + d.failure, 0),
    failures: list.reduce((s, d) => s + d.failure, 0),
    lastVerification: last
      ? {
          at: last.createdAt,
          by: last.actor?.fullName ?? null,
          recordsChecked: Number(m.recordsChecked ?? 0),
          intact: m.intact === true,
          breaks: Number(m.breaks ?? 0),
        }
      : null,
  };
}

export const EXPORT_MAX_ROWS = 10_000;

// A spreadsheet could run a cell starting with = + - @ as a formula; such
// values are prefixed with ' so they are shown as text.
function csvCell(v: unknown): string {
  let s =
    v === null || v === undefined
      ? ""
      : typeof v === "string"
        ? v
        : JSON.stringify(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// The filtered trail as CSV, newest first, capped. The download itself is
// recorded in the trail (who, which filters, how many rows).
export async function exportCsv(
  actorId: string,
  query: ExportAuditLogsQuery,
): Promise<{ csv: string; rows: number; truncated: boolean }> {
  const logs = await auditRepository.listForExport(query, EXPORT_MAX_ROWS + 1);
  const truncated = logs.length > EXPORT_MAX_ROWS;
  const rows = logs.slice(0, EXPORT_MAX_ROWS);
  const header = [
    "createdAt",
    "actorName",
    "actorRole",
    "actorId",
    "action",
    "outcome",
    "resourceType",
    "resourceId",
    "electionId",
    "metadata",
    "id",
  ];
  const lines = rows.map((l) =>
    [
      l.createdAt.toISOString(),
      l.actor?.fullName ?? "System",
      l.actor?.role ?? "",
      l.actorId,
      l.action,
      l.outcome,
      l.resourceType,
      l.resourceId,
      l.electionId,
      l.metadata,
      l.id,
    ]
      .map(csvCell)
      .join(","),
  );
  await writeAuditLog({
    actorId,
    action: "AUDIT_LOG_EXPORTED",
    outcome: "SUCCESS",
    metadata: {
      rows: rows.length,
      truncated,
      filters: Object.fromEntries(
        Object.entries(query)
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v]),
      ),
    },
  });
  return {
    csv: [header.join(","), ...lines].join("\r\n") + "\r\n",
    rows: rows.length,
    truncated,
  };
}
