"use client";

import { useQuery } from "@tanstack/react-query";
import * as approvalsService from "@/services/approvals.service";
import * as audit from "@/services/audit.service";

// Every approval request about one election (opening voting, new dates,
// cancellation, publication), newest first.
export function useElectionApprovals(electionId: string, enabled = true) {
  return useQuery({
    queryKey: ["approval-requests", "election", electionId],
    queryFn: () =>
      approvalsService.listApprovalRequests({
        resourceId: electionId,
        pageSize: 100,
      }),
    select: (d) => d.requests,
    enabled: enabled && !!electionId,
  });
}

// What happened to the election itself: preparation, candidates, approvals,
// voting opened and closed, results. Individual votes (VOTE_CAST) and
// sign-ins are left out; they are in the full audit trail.
export const LIFECYCLE_ACTIONS = [
  "ELECTION_CREATED",
  "ELECTION_UPDATED",
  "ELECTION_SUBMITTED_FOR_APPROVAL",
  "ELECTION_APPROVED",
  "ELECTION_REJECTED",
  "ELECTION_ACTIVATED",
  "ELECTION_RESCHEDULED",
  "ELECTION_CANCELLED",
  "ELECTION_CLOSED",
  "CLOSING_REMINDER_SENT",
  "POSITION_CREATED",
  "POSITION_UPDATED",
  "POSITION_DELETED",
  "CANDIDATE_APPROVED",
  "CANDIDATE_REJECTED",
  "CANDIDATE_WITHDRAWN",
  "APPROVAL_REQUESTED",
  "APPROVAL_DECIDED",
  "APPROVAL_EXECUTED",
  "APPROVAL_REJECTED",
  "APPROVAL_EXPIRED",
  "RESULTS_TALLIED",
  "RESULTS_PUBLISHED",
];
export const HISTORY_LIMIT = 200;

// Auditors and administrators only (the audit trail is closed to officers).
export function useElectionHistory(electionId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["audit-logs", "election-history", electionId],
    queryFn: () =>
      audit.listAuditLogs(
        { electionId, action: LIFECYCLE_ACTIONS.join(",") },
        1,
        HISTORY_LIMIT,
      ),
    enabled: enabled && !!electionId,
  });
}
