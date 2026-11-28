"use client";

import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import * as resultsService from "@/services/results.service";

export function useResults(electionId: string, enabled = true) {
  return useQuery({
    queryKey: ["results", electionId],
    queryFn: () => resultsService.getResults(electionId),
    enabled,
    staleTime: 5 * 60_000, // published results do not change
  });
}

// While voting is open (staff only), turnout refreshes every 30 seconds.
export function useTurnout(electionId: string, enabled = true, live = false) {
  return useQuery({
    queryKey: ["turnout", electionId],
    queryFn: () => resultsService.getTurnout(electionId),
    enabled,
    staleTime: live ? 0 : 5 * 60_000,
    refetchInterval: live ? 30_000 : false,
  });
}

// Results for several elections at once (winners on the results list).
export function useResultsFor(electionIds: string[]) {
  const results = useQueries({
    queries: electionIds.map((id) => ({
      queryKey: ["results", id],
      queryFn: () => resultsService.getResults(id),
      staleTime: 5 * 60_000,
    })),
  });
  const byElection = new Map(electionIds.map((id, i) => [id, results[i]?.data]));
  return { byElection };
}

// Officer steps after voting: close, tally, ask for publication. Each one
// refreshes everything it can change.
export function useResultsActions(electionId: string) {
  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["results", electionId] });
    queryClient.invalidateQueries({ queryKey: ["turnout", electionId] });
    queryClient.invalidateQueries({ queryKey: ["elections"] });
    queryClient.invalidateQueries({ queryKey: ["approval-requests"] });
  };
  return {
    close: useMutation({ mutationFn: (reason?: string) => resultsService.closeVoting(electionId, reason), onSuccess: refresh }),
    tally: useMutation({ mutationFn: () => resultsService.tallyResults(electionId), onSuccess: refresh }),
    requestPublication: useMutation({ mutationFn: () => resultsService.requestPublication(electionId), onSuccess: refresh }),
  };
}