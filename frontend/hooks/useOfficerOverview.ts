"use client";

import { useQueries } from "@tanstack/react-query";
import * as electionsService from "@/services/elections.service";
import * as resultsService from "@/services/results.service";
import type { Election } from "@/types/api";

// Candidate applications waiting for an officer's review, per election.
// Only elections in the application stage (APPROVED) are asked.
export function usePendingApplications(elections: Election[]) {
  const open = elections.filter((e) => e.status === "APPROVED");
  const results = useQueries({
    queries: open.map((e) => ({
      queryKey: ["candidates", e.id],
      queryFn: () => electionsService.listCandidates(e.id),
    })),
  });
  const rows = open
    .map((e, i) => ({ election: e, waiting: (results[i]?.data ?? []).filter((c) => c.status === "PENDING_REVIEW").length }))
    .filter((r) => r.waiting > 0);
  return {
    rows,
    total: rows.reduce((s, r) => s + r.waiting, 0),
    isLoading: results.some((r) => r.isLoading),
  };
}

// Turnout so far for elections where voting is open; refreshed every 30
// seconds. Staff only: members never see live turnout.
export function useLiveTurnout(elections: Election[]) {
  const live = elections.filter((e) => e.status === "ACTIVE");
  const results = useQueries({
    queries: live.map((e) => ({
      queryKey: ["turnout", e.id],
      queryFn: () => resultsService.getTurnout(e.id),
      staleTime: 0,
      refetchInterval: 30_000,
    })),
  });
  return {
    rows: live.map((e, i) => ({ election: e, turnout: results[i]?.data })),
    updatedAt: Math.max(0, ...results.map((r) => r.dataUpdatedAt)),
    isLoading: results.some((r) => r.isLoading),
  };
}