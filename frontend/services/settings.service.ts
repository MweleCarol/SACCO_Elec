import { api } from "@/services/api/axios";
import type { ApiSuccess, ApprovalRequest, EditableSettings, Features, SettingsView } from "@/types/api";

// Settings (API_CONTRACT.md, "Settings").

// Staff: the editable settings and the fixed security rules.
export async function getSettings(): Promise<SettingsView> {
  const res = await api.get<ApiSuccess<SettingsView>>("/settings");
  return res.data.data;
}

// Anyone signed in: which AI helpers are switched on.
export async function getFeatures(): Promise<Features> {
  const res = await api.get<ApiSuccess<Features>>("/settings/features");
  return res.data.data;
}

// Administrators. Needs another administrator's approval.
export async function requestSettingsChange(changes: Partial<EditableSettings>, reason: string): Promise<ApprovalRequest> {
  const res = await api.post<ApiSuccess<ApprovalRequest>>("/settings/change-request", { ...changes, reason });
  return res.data.data;
}