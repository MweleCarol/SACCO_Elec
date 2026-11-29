import { z } from "zod";

// One record from the simulated "SACCO export." membershipStatus maps
// directly to the MembershipStatus enum already on User — anything other
// than ACTIVE gets synced but won't be eligible to register or vote.
const memberRecordSchema = z.object({
  membershipNumber: z.string().trim().min(1),
  nationalId: z.string().trim().min(1).optional(),
  fullName: z.string().trim().min(2),
  branch: z.string().trim().min(1),
  email: z.string().trim().toLowerCase().email().optional(),
  membershipStatus: z
    .enum(["ACTIVE", "INACTIVE", "SUSPENDED", "EXITED"])
    .default("ACTIVE"),
});

// Up to 2000 members per run (one request); larger exports are sent in parts.
export const MAX_RECORDS_PER_RUN = 2000;

export const runSyncSchema = z.object({
  records: z
    .array(memberRecordSchema)
    .min(1, "At least one member record is required.")
    .max(
      MAX_RECORDS_PER_RUN,
      `Send at most ${MAX_RECORDS_PER_RUN} records at a time.`,
    ),
  // Check every record and report what would happen, without saving.
  dryRun: z.boolean().default(false),
});

export type RunSyncInput = z.infer<typeof runSyncSchema>;
export type MemberRecord = z.infer<typeof memberRecordSchema>;

export const listRunsQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(50).default(10),
});
export type ListRunsQuery = z.infer<typeof listRunsQuerySchema>;
