import type { UserRole } from "@/types/api";

// Formats a UserRole into a human-readable label
export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case "ELECTION_OFFICER":
      return "Election Officer";
    case "ELECTION_ADMINISTRATOR":
      return "Administrator";
    case "AUDITOR":
      return "Auditor";
    case "MEMBER":
    default:
      return "Member";
  }
}