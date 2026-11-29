"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as syncService from "@/services/membershipSync.service";
import type { MemberRecordInput } from "@/types/api";

export function useSyncRuns() {
  return useQuery({ queryKey: ["membership-sync", "runs"], queryFn: () => syncService.listRuns(10) });
}

export function usePreviewSync() {
  return useMutation({ mutationFn: (records: MemberRecordInput[]) => syncService.runSync(records, true) });
}

// A real run changes accounts, so the user list and history refresh.
export function useRunSync() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (records: MemberRecordInput[]) => syncService.runSync(records, false),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["membership-sync"] });
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });
}