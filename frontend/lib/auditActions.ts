// Audit actions in plain words for people reading the trail. The code name
// stays visible next to it, so an auditor can still search and cite it.
// Unknown actions fall back to a readable form of the code.

export type AuditGroup =
  | "Sign-in and accounts"
  | "Elections"
  | "Candidates"
  | "Voting and results"
  | "Approvals"
  | "Administration"
  | "Audit and AI";

const A: Record<string, [string, AuditGroup]> = {
  LOGIN_SUCCESS: ["Signed in", "Sign-in and accounts"],
  LOGIN_FAILED: ["Sign-in failed", "Sign-in and accounts"],
  LOGIN_BLOCKED: [
    "Sign-in blocked (too many failures)",
    "Sign-in and accounts",
  ],
  LOGIN_MFA_CHALLENGE_ISSUED: [
    "Asked for a two-factor code",
    "Sign-in and accounts",
  ],
  LOGOUT: ["Signed out", "Sign-in and accounts"],
  TOKEN_REFRESHED: ["Session renewed", "Sign-in and accounts"],
  REFRESH_TOKEN_REUSE_DETECTED: [
    "Stolen session suspected (token reused)",
    "Sign-in and accounts",
  ],
  REGISTRATION_COMPLETED: ["Member registered a login", "Sign-in and accounts"],
  REGISTRATION_FAILED: ["Member registration failed", "Sign-in and accounts"],
  PASSWORD_CHANGED: ["Changed password", "Sign-in and accounts"],
  PROFILE_UPDATED: ["Updated own profile", "Sign-in and accounts"],
  MFA_ENABLED: ["Turned on two-factor sign-in", "Sign-in and accounts"],
  MFA_DISABLED: ["Turned off two-factor sign-in", "Sign-in and accounts"],
  MFA_DISABLE_FAILED: [
    "Failed to turn off two-factor sign-in",
    "Sign-in and accounts",
  ],
  MFA_ENROLL_REFUSED: ["Two-factor setup refused", "Sign-in and accounts"],
  MFA_VERIFICATION_FAILED: ["Wrong two-factor code", "Sign-in and accounts"],
  MFA_BACKUP_CODE_USED: ["Used a backup code", "Sign-in and accounts"],
  MFA_BACKUP_CODES_REGENERATED: [
    "Made new backup codes",
    "Sign-in and accounts",
  ],
  ELECTION_CREATED: ["Created an election", "Elections"],
  ELECTION_UPDATED: ["Edited an election", "Elections"],
  ELECTION_SUBMITTED_FOR_APPROVAL: ["Sent an election for review", "Elections"],
  ELECTION_APPROVED: ["Approved an election", "Elections"],
  ELECTION_REJECTED: ["Sent an election back to draft", "Elections"],
  ELECTION_ACTIVATED: ["Opened voting", "Elections"],
  ELECTION_RESCHEDULED: ["Changed voting dates", "Elections"],
  ELECTION_CANCELLED: ["Cancelled an election", "Elections"],
  ELECTION_CLOSED: ["Closed voting", "Elections"],
  CLOSING_REMINDER_SENT: ["Reminded members who had not voted", "Elections"],
  POSITION_CREATED: ["Added a position", "Elections"],
  POSITION_UPDATED: ["Edited a position", "Elections"],
  POSITION_DELETED: ["Removed a position", "Elections"],
  CANDIDATE_REGISTERED: ["Applied as a candidate", "Candidates"],
  CANDIDATE_APPROVED: ["Approved a candidate", "Candidates"],
  CANDIDATE_REJECTED: ["Rejected a candidate", "Candidates"],
  CANDIDATE_WITHDRAWN: ["Withdrew a candidate", "Candidates"],
  CANDIDATE_STATUS_CHANGED: ["Changed a candidate's status", "Candidates"],
  VOTE_CAST: ["Voted (choices are secret)", "Voting and results"],
  RESULTS_TALLIED: ["Counted the votes", "Voting and results"],
  RESULTS_PUBLISHED: ["Published results", "Voting and results"],
  APPROVAL_REQUESTED: ["Asked for approval", "Approvals"],
  APPROVAL_DECIDED: ["Approved or rejected a request", "Approvals"],
  APPROVAL_EXECUTED: ["Request carried out", "Approvals"],
  APPROVAL_REJECTED: ["Request rejected", "Approvals"],
  APPROVAL_EXPIRED: ["Request expired", "Approvals"],
  ADMIN_ACCOUNT_CREATED: ["Created a staff account", "Administration"],
  STAFF_ACCOUNT_ACTIVATED: ["Staff account activated", "Administration"],
  USER_ROLE_CHANGED: ["Changed someone's role", "Administration"],
  USER_UPDATED_BY_ADMIN: ["Changed an account", "Administration"],
  MFA_RESET_BY_ADMIN: ["Reset someone's two-factor sign-in", "Administration"],
  MEMBERSHIP_SYNC_COMPLETED: ["Imported members", "Administration"],
  SETTINGS_CHANGED: ["Changed system settings", "Administration"],
  AUDIT_CHAIN_VERIFIED: [
    "Checked the audit trail for tampering",
    "Audit and AI",
  ],
  AUDIT_LOG_EXPORTED: ["Downloaded the audit trail", "Audit and AI"],
  GOVERNANCE_SCAN_COMPLETED: ["Automatic governance check ran", "Audit and AI"],
  AI_COPILOT_QUERY: ["Asked the Copilot (question not stored)", "Audit and AI"],
  AI_ASSISTANT_QUERY: [
    "Asked the help assistant (question not stored)",
    "Audit and AI",
  ],
};

export function actionLabel(code: string): string {
  return (
    A[code]?.[0] ??
    code.charAt(0) + code.slice(1).toLowerCase().replace(/_/g, " ")
  );
}

export function actionGroup(code: string): AuditGroup | "Other" {
  return A[code]?.[1] ?? "Other";
}

// Changes an auditor should look at: who holds power, what was published,
// settings, and the trail itself.
export const SENSITIVE_ACTIONS = [
  "APPROVAL_EXECUTED",
  "RESULTS_PUBLISHED",
  "ELECTION_CANCELLED",
  "ELECTION_RESCHEDULED",
  "USER_ROLE_CHANGED",
  "STAFF_ACCOUNT_ACTIVATED",
  "MFA_RESET_BY_ADMIN",
  "SETTINGS_CHANGED",
  "USER_UPDATED_BY_ADMIN",
  "AUDIT_LOG_EXPORTED",
  "REFRESH_TOKEN_REUSE_DETECTED",
  "LOGIN_BLOCKED",
];
