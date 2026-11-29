"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as settingsService from "@/services/settings.service";
import type { EditableSettings } from "@/types/api";

export function useSettings(enabled = true) {
  return useQuery({ queryKey: ["settings"], queryFn: settingsService.getSettings, enabled });
}

// Which AI helpers are on. Rarely changes, so kept for 5 minutes.
export function useFeatures(enabled = true) {
  return useQuery({ queryKey: ["settings", "features"], queryFn: settingsService.getFeatures, enabled, staleTime: 5 * 60_000 });
}

export function useRequestSettingsChange() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { changes: Partial<EditableSettings>; reason: string }) => settingsService.requestSettingsChange(v.changes, v.reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      queryClient.invalidateQueries({ queryKey: ["approval-requests"] });
    },
  });
}