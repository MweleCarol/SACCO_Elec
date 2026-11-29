import { api } from "@/services/api/axios";
import type {
  ApiSuccess,
  MemberRecordInput,
  SyncResult,
  SyncRun,
} from "@/types/api";

// Membership sync (API_CONTRACT.md, "Membership sync"). Election administrators only.

// dryRun: check every record and report what would happen; nothing is saved.
export async function runSync(
  records: MemberRecordInput[],
  dryRun: boolean,
): Promise<SyncResult> {
  const res = await api.post<ApiSuccess<SyncResult>>("/membership-sync/run", {
    records,
    dryRun,
  });
  return res.data.data;
}

export async function listRuns(limit = 10): Promise<SyncRun[]> {
  const res = await api.get<ApiSuccess<SyncRun[]>>("/membership-sync/runs", {
    params: { limit },
  });
  return res.data.data;
}
