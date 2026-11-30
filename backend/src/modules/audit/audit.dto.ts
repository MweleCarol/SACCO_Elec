import { AuditLog, AuditOutcome, UserRole } from "@prisma/client";

export interface AuditLogDto {
  id: string;
  actorId: string | null;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  electionId: string | null;
  outcome: AuditOutcome;
  metadata: unknown;
  createdAt: Date;
  // Who did it, for readers of the trail; null for the system itself.
  actor: { fullName: string; role: UserRole } | null;
}

// previousHash/currentHash are deliberately excluded: they're chain-
// verification internals, not something a reader of the trail needs.
export function toAuditLogDto(
  log: AuditLog & { actor?: { fullName: string; role: UserRole } | null },
): AuditLogDto {
  return {
    id: log.id,
    actorId: log.actorId,
    action: log.action,
    resourceType: log.resourceType,
    resourceId: log.resourceId,
    electionId: log.electionId,
    outcome: log.outcome,
    metadata: log.metadata,
    createdAt: log.createdAt,
    actor: log.actor
      ? { fullName: log.actor.fullName, role: log.actor.role }
      : null,
  };
}

export interface ActivityDayDto {
  date: string;
  success: number;
  failure: number;
}
export interface AuditStatsDto {
  days: ActivityDayDto[]; // oldest first, every day present
  total: number;
  failures: number;
  lastVerification: {
    at: Date;
    by: string | null;
    recordsChecked: number;
    intact: boolean;
    breaks: number;
  } | null;
}

export interface ChainBreak {
  auditLogId: string;
  reason: "HASH_MISMATCH" | "LINK_MISMATCH";
  createdAt: Date;
}

export interface ChainVerificationResult {
  recordsChecked: number;
  intact: boolean;
  breaks: ChainBreak[];
}
