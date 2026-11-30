"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as audit from "@/services/audit.service";
import type { AuditFilters } from "@/types/api";

export function useAuditLogs(filters: AuditFilters, page: number, pageSize = 50, enabled = true) {
  return useQuery({
    queryKey: ["audit-logs", filters, page, pageSize],
    queryFn: () => audit.listAuditLogs(filters, page, pageSize),
    placeholderData: keepPreviousData,
    enabled,
  });
}

// A total only (one row asked for), e.g. failed sign-ins today.
export function useAuditCount(filters: AuditFilters, enabled = true) {
  return useQuery({
    queryKey: ["audit-logs", "count", filters],
    queryFn: () => audit.listAuditLogs(filters, 1, 1),
    select: (d) => d.pagination.totalCount,
    enabled,
  });
}

export function useAuditActions() {
  return useQuery({ queryKey: ["audit-logs", "actions"], queryFn: audit.listActions, staleTime: 5 * 60_000 });
}

export function useAuditStats(days = 14) {
  return useQuery({ queryKey: ["audit-logs", "stats", days], queryFn: () => audit.getStats(days) });
}

// The check and the export are both written to the trail, so the lists refresh.
export function useAuditTools() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["audit-logs"] });
  return {
    verify: useMutation({ mutationFn: audit.verifyChain, onSuccess: refresh }),
    exportCsv: useMutation({ mutationFn: audit.exportCsv, onSuccess: refresh }),
  };
}