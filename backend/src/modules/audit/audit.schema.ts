import { z } from "zod";

export const listAuditLogsQuerySchema = z.object({
  actorId: z.string().uuid().optional(),
  action: z.string().optional(),
  resourceType: z.string().optional(),
  resourceId: z.string().optional(),
  electionId: z.string().uuid().optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  outcome: z.enum(["SUCCESS", "FAILURE"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(200).default(50),
});

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;

export const auditLogIdParamSchema = z.object({ id: z.string().uuid() });

export const verifyChainQuerySchema = z.object({
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
});

export type VerifyChainQuery = z.infer<typeof verifyChainQuerySchema>;

// The same filters, for a CSV download (no paging; capped on the server).
export const exportAuditLogsQuerySchema = listAuditLogsQuerySchema.omit({ page: true, pageSize: true });
export type ExportAuditLogsQuery = z.infer<typeof exportAuditLogsQuerySchema>;

export const auditStatsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(14),
});
export type AuditStatsQuery = z.infer<typeof auditStatsQuerySchema>;
