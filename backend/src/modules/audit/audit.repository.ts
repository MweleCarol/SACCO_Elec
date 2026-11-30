import { prisma } from "../../config/prisma";
import { AuditLog, Prisma } from "@prisma/client";

const ACTOR = { actor: { select: { fullName: true, role: true } } } as const;

export function findById(id: string) {
  return prisma.auditLog.findUnique({ where: { id }, include: ACTOR });
}

export interface ListAuditLogsFilters {
  actorId?: string;
  action?: string;
  resourceType?: string;
  resourceId?: string;
  electionId?: string;
  dateFrom?: Date;
  dateTo?: Date;
  outcome?: "SUCCESS" | "FAILURE";
  page: number;
  pageSize: number;
}

function whereFor(
  filters: Omit<ListAuditLogsFilters, "page" | "pageSize">,
): Prisma.AuditLogWhereInput {
  return {
    ...(filters.actorId ? { actorId: filters.actorId } : {}),
    // One action, or several separated by commas.
    ...(filters.action
      ? {
          action: filters.action.includes(",")
            ? {
                in: filters.action
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
              }
            : filters.action,
        }
      : {}),
    ...(filters.resourceType ? { resourceType: filters.resourceType } : {}),
    ...(filters.resourceId ? { resourceId: filters.resourceId } : {}),
    ...(filters.electionId ? { electionId: filters.electionId } : {}),
    ...(filters.dateFrom || filters.dateTo
      ? {
          createdAt: {
            ...(filters.dateFrom ? { gte: filters.dateFrom } : {}),
            ...(filters.dateTo ? { lte: filters.dateTo } : {}),
          },
        }
      : {}),
    ...(filters.outcome ? { outcome: filters.outcome } : {}),
  };
}

export function listLogs(filters: ListAuditLogsFilters) {
  const where = whereFor(filters);
  return prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
      orderBy: { createdAt: "desc" },
      include: ACTOR,
    }),
    prisma.auditLog.count({ where }),
  ]);
}

// For a CSV download: newest first, at most `take` rows.
export function listForExport(
  filters: Omit<ListAuditLogsFilters, "page" | "pageSize">,
  take: number,
) {
  return prisma.auditLog.findMany({
    where: whereFor(filters),
    orderBy: { createdAt: "desc" },
    take,
    include: ACTOR,
  });
}

// Every action name used so far, with how often, for the filter list.
export function countByAction() {
  return prisma.auditLog.groupBy({
    by: ["action"],
    _count: { _all: true },
    orderBy: { action: "asc" },
  });
}

// Entries per day (in the governance time zone) and outcome, since `since`.
export function countPerDay(since: Date, timeZone: string) {
  return prisma.$queryRaw<
    { day: string; outcome: "SUCCESS" | "FAILURE"; count: bigint }[]
  >`
    SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS day,
           "outcome"::text AS outcome, COUNT(*) AS count
    FROM "AuditLog"
    WHERE "createdAt" >= ${since}
    GROUP BY 1, 2`;
}

export function findLastVerification() {
  return prisma.auditLog.findFirst({
    where: { action: "AUDIT_CHAIN_VERIFIED" },
    orderBy: { createdAt: "desc" },
    include: ACTOR,
  });
}

// One batch of the chain in write order (oldest first). `after` is the last row
// of the previous batch, so memory use stays bounded however long the chain is.
export function listVerificationBatch(params: {
  dateFrom?: Date;
  dateTo?: Date;
  after?: { createdAt: Date; id: string };
  take: number;
}): Promise<AuditLog[]> {
  const and: Prisma.AuditLogWhereInput[] = [];
  if (params.dateFrom) and.push({ createdAt: { gte: params.dateFrom } });
  if (params.dateTo) and.push({ createdAt: { lte: params.dateTo } });
  if (params.after) {
    and.push({
      OR: [
        { createdAt: { gt: params.after.createdAt } },
        { createdAt: params.after.createdAt, id: { gt: params.after.id } },
      ],
    });
  }

  return prisma.auditLog.findMany({
    where: and.length ? { AND: and } : {},
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: params.take,
  });
}

export function countByActorAndActions(
  actorId: string,
  actions: string[],
  since: Date,
): Promise<number> {
  return prisma.auditLog.count({
    where: { actorId, action: { in: actions }, createdAt: { gte: since } },
  });
}
