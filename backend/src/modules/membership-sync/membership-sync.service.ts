import crypto from "crypto";
import bcrypt from "bcrypt";
import { Prisma, User } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { logger } from "../../config/logger";
import { writeAuditLog } from "../audit/audit.service";
import { MemberRecord } from "./membership-sync.schema";

type Outcome = "created" | "updated" | "unchanged" | "failed";

export interface SyncRowDto {
  membershipNumber: string;
  fullName: string;
  outcome: Outcome;
  // For "updated": which synced fields differ (never their values).
  changes?: string[];
  reason?: string;
}

export interface SyncResultDto {
  dryRun: boolean;
  recordsProcessed: number;
  recordsCreated: number;
  recordsUpdated: number;
  recordsUnchanged: number;
  recordsFailed: number;
  errors: { membershipNumber: string; reason: string }[];
  // Every record's outcome; only for a dry run (the preview).
  rows?: SyncRowDto[];
}

// Placeholder email for members whose export record has no email yet —
// they cannot log in with this (no password is ever set for it), and
// /auth/register requires them to supply a real email before activation,
// at which point this placeholder gets overwritten. Needed because User.email
// is @unique and NOT NULL, so a synced-but-not-yet-registered member must
// have SOME value here.
function placeholderEmail(membershipNumber: string): string {
  return `pending+${membershipNumber.toLowerCase()}@sevs.local`;
}

// The fields a sync owns. Email, password and account status belong to the
// member once they have registered, so a re-sync never touches them.
const SYNCED_FIELDS = [
  "fullName",
  "nationalId",
  "branch",
  "membershipStatus",
] as const;

function changedFields(existing: User, record: MemberRecord): string[] {
  return SYNCED_FIELDS.filter((f) => {
    const incoming = record[f];
    // A record without a national ID leaves the stored one alone.
    if (f === "nationalId" && incoming === undefined) return false;
    return (existing[f] ?? undefined) !== incoming;
  });
}

// Would this record clash with another account's unique email or national ID?
async function findClash(
  record: MemberRecord,
  existingId: string | null,
): Promise<string | null> {
  const or: Prisma.UserWhereInput[] = [];
  if (!existingId && record.email) or.push({ email: record.email });
  if (record.nationalId) or.push({ nationalId: record.nationalId });
  if (or.length === 0) return null;
  const other = await prisma.user.findFirst({
    where: { OR: or, ...(existingId ? { id: { not: existingId } } : {}) },
    select: { email: true, nationalId: true },
  });
  if (!other) return null;
  return other.nationalId && other.nationalId === record.nationalId
    ? "Another account already uses this national ID."
    : "Another account already uses this email.";
}

// One record at a time, not a single bulk operation, deliberately: a
// malformed row 400 records into a 500-record export shouldn't roll back
// the 399 good ones ahead of it. Each record's success/failure is
// independent and reported individually in the result.
async function syncOneRecord(
  record: MemberRecord,
  unusableHash: string,
  dryRun: boolean,
): Promise<{ outcome: Outcome; changes?: string[]; reason?: string }> {
  try {
    const existing = await prisma.user.findUnique({
      where: { membershipNumber: record.membershipNumber },
    });

    if (existing) {
      const changes = changedFields(existing, record);
      if (changes.length === 0) {
        if (!dryRun)
          await prisma.user.update({
            where: { id: existing.id },
            data: { lastSyncedAt: new Date() },
          });
        return { outcome: "unchanged" };
      }
      if (dryRun) {
        const clash = changes.includes("nationalId")
          ? await findClash(record, existing.id)
          : null;
        return clash
          ? { outcome: "failed", reason: clash }
          : { outcome: "updated", changes };
      }
      // Only fields that are genuinely re-synced from the source of truth.
      // Never email, passwordHash or status: a re-sync must not reactivate a
      // password or flip an ACTIVE member back to PENDING_ACTIVATION.
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          fullName: record.fullName,
          nationalId: record.nationalId,
          branch: record.branch,
          membershipStatus: record.membershipStatus,
          lastSyncedAt: new Date(),
        },
      });
      return { outcome: "updated", changes };
    }

    if (dryRun) {
      const clash = await findClash(record, null);
      return clash
        ? { outcome: "failed", reason: clash }
        : { outcome: "created" };
    }

    await prisma.user.create({
      data: {
        email: record.email ?? placeholderEmail(record.membershipNumber),
        passwordHash: unusableHash,
        role: "MEMBER",
        status: "PENDING_ACTIVATION",
        fullName: record.fullName,
        membershipNumber: record.membershipNumber,
        nationalId: record.nationalId,
        branch: record.branch,
        membershipStatus: record.membershipStatus,
        lastSyncedAt: new Date(),
      },
    });
    return { outcome: "created" };
  } catch (err) {
    // The client gets a short, safe reason. Raw Prisma messages include query
    // snippets and schema names, so they go to the server log only.
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const target = err.meta?.target;
      const fields = Array.isArray(target)
        ? target.join(", ")
        : typeof target === "string"
          ? target
          : "";
      return {
        outcome: "failed",
        reason: fields
          ? `Another account already uses this ${fields}.`
          : "Another account already uses this email, membership number or national ID.",
      };
    }
    logger.error("Membership sync record failed", {
      membershipNumber: record.membershipNumber,
      message: err instanceof Error ? err.message : String(err),
    });
    return { outcome: "failed", reason: "This record could not be saved." };
  }
}

export async function runMembershipSync(
  records: MemberRecord[],
  actingAdminId: string,
  dryRun = false,
): Promise<SyncResultDto> {
  const result: SyncResultDto = {
    dryRun,
    recordsProcessed: records.length,
    recordsCreated: 0,
    recordsUpdated: 0,
    recordsUnchanged: 0,
    recordsFailed: 0,
    errors: [],
    ...(dryRun ? { rows: [] } : {}),
  };

  // New members get a password hash nobody can match until they register.
  // One per run: hashing per record made large imports take minutes, and a
  // hash of 32 random bytes that are thrown away is just as unusable.
  const unusableHash = dryRun
    ? ""
    : await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 12);
  const seen = new Set<string>();

  for (const record of records) {
    const outcome = seen.has(record.membershipNumber)
      ? {
          outcome: "failed" as const,
          reason: "This membership number appears more than once in the file.",
        }
      : await syncOneRecord(record, unusableHash, dryRun);
    seen.add(record.membershipNumber);

    if (outcome.outcome === "created") result.recordsCreated++;
    else if (outcome.outcome === "updated") result.recordsUpdated++;
    else if (outcome.outcome === "unchanged") result.recordsUnchanged++;
    else {
      result.recordsFailed++;
      result.errors.push({
        membershipNumber: record.membershipNumber,
        reason: outcome.reason ?? "Unknown",
      });
    }
    result.rows?.push({
      membershipNumber: record.membershipNumber,
      fullName: record.fullName,
      ...outcome,
    });
  }

  // A preview changes nothing, so it is not audited.
  if (dryRun) return result;

  // This IS the "MembershipSyncRun" history from the original 17-table
  // design, now living as a single AuditLog row instead of its own table
  // — the consolidation decision from Section 2.1 of the schema review.
  await writeAuditLog({
    actorId: actingAdminId,
    action: "MEMBERSHIP_SYNC_COMPLETED",
    outcome: "SUCCESS", // sync can partially fail without the overall action being a failure
    metadata: {
      recordsProcessed: result.recordsProcessed,
      recordsCreated: result.recordsCreated,
      recordsUpdated: result.recordsUpdated,
      recordsUnchanged: result.recordsUnchanged,
      recordsFailed: result.recordsFailed,
      errorSummary: result.errors,
    },
  });

  return result;
}

export interface SyncRunDto {
  id: string;
  ranAt: Date;
  ranBy: string | null; // the administrator's name
  recordsProcessed: number;
  recordsCreated: number;
  recordsUpdated: number;
  recordsUnchanged: number | null; // null for runs before this was counted
  recordsFailed: number;
  errors: { membershipNumber: string; reason: string }[];
}

// Past runs, newest first, read from the audit log.
export async function listRuns(limit: number): Promise<SyncRunDto[]> {
  const logs = await prisma.auditLog.findMany({
    where: { action: "MEMBERSHIP_SYNC_COMPLETED" },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: { actor: { select: { fullName: true } } },
  });
  return logs.map((l) => {
    const m = (l.metadata ?? {}) as Record<string, unknown>;
    const n = (k: string) => (typeof m[k] === "number" ? (m[k] as number) : 0);
    return {
      id: l.id,
      ranAt: l.createdAt,
      ranBy: l.actor?.fullName ?? null,
      recordsProcessed: n("recordsProcessed"),
      recordsCreated: n("recordsCreated"),
      recordsUpdated: n("recordsUpdated"),
      recordsUnchanged:
        typeof m.recordsUnchanged === "number" ? m.recordsUnchanged : null,
      recordsFailed: n("recordsFailed"),
      errors: Array.isArray(m.errorSummary)
        ? (m.errorSummary as SyncRunDto["errors"])
        : [],
    };
  });
}
