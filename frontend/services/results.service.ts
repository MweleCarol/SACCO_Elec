import { api } from "@/services/api/axios";
import type { ApiSuccess, ApprovalRequest, Election, Result, Turnout } from "@/types/api";

// Members can read results and turnout only once results are published (403
// before that). Officers, administrators and auditors can read them any time.

export async function getResults(electionId: string): Promise<Result[]> {
  const res = await api.get<ApiSuccess<Result[]>>(`/elections/${electionId}/results`);
  return res.data.data;
}

export async function getTurnout(electionId: string): Promise<Turnout> {
  const res = await api.get<ApiSuccess<Turnout>>(`/elections/${electionId}/turnout`);
  return res.data.data;
}

// Officers. Before the scheduled end a reason (10+ characters) is required.
export async function closeVoting(electionId: string, reason?: string): Promise<Election> {
  const res = await api.post<ApiSuccess<Election>>(`/elections/${electionId}/close`, reason ? { reason } : {});
  return res.data.data;
}

// Officers. Counts the votes; can be re-run until publication is requested.
export async function tallyResults(electionId: string): Promise<void> {
  await api.post(`/elections/${electionId}/results/tally`, {});
}

// Officers. Needs approval from other staff before members can see results.
export async function requestPublication(electionId: string): Promise<ApprovalRequest> {
  const res = await api.post<ApiSuccess<ApprovalRequest>>(`/elections/${electionId}/results/publish`, {});
  return res.data.data;
}