import { api } from "@/services/api/axios";
import type {
  ApiSuccess,
  AuditFilters,
  AuditLogList,
  AuditStats,
  ChainVerification,
} from "@/types/api";

// The audit trail (API_CONTRACT.md, "Audit"). Auditors and administrators.

const clean = (f: AuditFilters) =>
  Object.fromEntries(
    Object.entries(f).filter(([, v]) => v !== undefined && v !== ""),
  );

export async function listAuditLogs(
  filters: AuditFilters,
  page = 1,
  pageSize = 50,
): Promise<AuditLogList> {
  const res = await api.get<ApiSuccess<AuditLogList>>("/audit-logs", {
    params: { ...clean(filters), page, pageSize },
  });
  return res.data.data;
}

export async function listActions(): Promise<
  { action: string; count: number }[]
> {
  const res = await api.get<ApiSuccess<{ action: string; count: number }[]>>(
    "/audit-logs/actions",
  );
  return res.data.data;
}

export async function getStats(days = 14): Promise<AuditStats> {
  const res = await api.get<ApiSuccess<AuditStats>>("/audit-logs/stats", {
    params: { days },
  });
  return res.data.data;
}

// Recomputes every hash in the chain; the check itself is recorded.
export async function verifyChain(): Promise<ChainVerification> {
  const res = await api.get<ApiSuccess<ChainVerification>>(
    "/audit-logs/verify-chain",
  );
  return res.data.data;
}

// Downloads the filtered trail as a CSV file (the download is audited).
export async function exportCsv(
  filters: AuditFilters,
): Promise<{ rows: number; truncated: boolean }> {
  const res = await api.get<Blob>("/audit-logs/export", {
    params: clean(filters),
    responseType: "blob",
  });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = url;
  a.download =
    /filename="([^"]+)"/.exec(
      String(res.headers["content-disposition"] ?? ""),
    )?.[1] ?? "sevs-audit-log.csv";
  a.click();
  URL.revokeObjectURL(url);
  return {
    rows: Number(res.headers["x-rows"] ?? 0),
    truncated: res.headers["x-truncated"] === "true",
  };
}
