import type { User } from "@/types/api";
import type { BadgeTone } from "@/lib/electionStatus";

export const STAFF = [
  "ELECTION_OFFICER",
  "ELECTION_ADMINISTRATOR",
  "AUDITOR",
] as const;
export const isStaff = (u: Pick<User, "role">) =>
  (STAFF as readonly string[]).includes(u.role);

// Account status in words, with the tone used for its badge.
export function userStatusDisplay(u: User): { label: string; tone: BadgeTone } {
  switch (u.status) {
    case "ACTIVE":
      return { label: "Active", tone: "green" };
    case "SUSPENDED":
      return { label: "Suspended", tone: "red" };
    case "DEACTIVATED":
      return { label: "Deactivated", tone: "gray" };
    case "PENDING_ACTIVATION":
      return isStaff(u)
        ? { label: "Waiting for approval", tone: "amber" }
        : { label: "Not registered yet", tone: "blue" };
  }
}
