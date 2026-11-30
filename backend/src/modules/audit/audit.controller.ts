import { Request, Response } from "express";
import { sendSuccess } from "../../shared/responses/ApiResponse";
import * as auditService from "./audit.service";
import { AuditStatsQuery, ExportAuditLogsQuery, ListAuditLogsQuery, VerifyChainQuery } from "./audit.schema";

export async function list(req: Request, res: Response): Promise<void> {
  const query = res.locals.validated?.query as ListAuditLogsQuery;
  const result = await auditService.listLogs(query);
  sendSuccess(res, result, "Audit logs retrieved.");
}

export async function getById(req: Request, res: Response): Promise<void> {
  const { id } = res.locals.validated?.params as { id: string };
  const log = await auditService.getById(id);
  sendSuccess(res, log, "Audit log entry retrieved.");
}

export async function verifyChain(req: Request, res: Response): Promise<void> {
  const query = res.locals.validated?.query as VerifyChainQuery;
  const result = await auditService.verifyChainAndRecord(req.user!.id, query.dateFrom, query.dateTo);
  sendSuccess(res, result, result.intact ? "Audit chain is intact." : "Audit chain integrity issues detected.");
}

export async function actions(_req: Request, res: Response): Promise<void> {
  sendSuccess(res, await auditService.listActions(), "Audit actions retrieved.");
}

export async function stats(req: Request, res: Response): Promise<void> {
  const query = res.locals.validated?.query as AuditStatsQuery;
  sendSuccess(res, await auditService.getStats(query.days), "Audit activity retrieved.");
}

// A file download, not the usual JSON envelope.
export async function exportCsv(req: Request, res: Response): Promise<void> {
  const query = res.locals.validated?.query as ExportAuditLogsQuery;
  const { csv, rows, truncated } = await auditService.exportCsv(req.user!.id, query);
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="sevs-audit-log-${stamp}.csv"`);
  res.setHeader("X-Rows", String(rows));
  res.setHeader("X-Truncated", String(truncated));
  res.setHeader("Cache-Control", "no-store");
  res.status(200).send("\uFEFF" + csv); // byte-order mark so Excel reads UTF-8
}