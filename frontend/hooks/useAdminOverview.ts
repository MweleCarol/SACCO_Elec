"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import * as usersService from "@/services/users.service";
import * as resultsService from "@/services/results.service";
import type { Election } from "@/types/api";

// Account counts for the administrator's dashboard, from one request.
export function useAccountCounts() {
  const q = useQuery({ queryKey: ["users", "summary"], queryFn: usersService.getAccountSummary });
  const d = q.data;
  return {
    members: d?.members.total,
    membersRegistered: d?.members.active,
    membersPending: d?.members.pendingActivation,
    membersBlocked: d ? d.members.suspended + d.members.deactivated : undefined,
    staffWaiting: d?.staffWaitingForApproval,
    suspended: d?.suspended,
    isError: q.isError,
  };
}

// Turnout of the most recent elections whose voting has ended (cancelled ones
// had no voting), oldest first so the chart reads left to right in time.
export function useRecentTurnout(elections: Election[], count = 6) {
  const ended = elections
    .filter((e) => ["CLOSED", "RESULTS_PUBLISHED", "ARCHIVED"].includes(e.status) && !e.cancelledAt)
    .sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())
    .slice(0, count)
    .reverse();
  const results = useQueries({
    queries: ended.map((e) => ({
      queryKey: ["turnout", e.id],
      queryFn: () => resultsService.getTurnout(e.id),
      staleTime: 5 * 60_000,
    })),
  });
  return {
    rows: ended.map((e, i) => ({ election: e, turnout: results[i]?.data })),
    isLoading: results.some((r) => r.isLoading),
  };
}