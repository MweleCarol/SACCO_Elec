import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { AppError } from "../../shared/errors/AppError";

// What the officer must confirm because SEVS cannot know it. Each says where
// to look. When SEVS holds the data (e.g. dues in membership sync), the item
// moves out of this list and becomes a system check below.
export const ATTESTATION_IDS = ["consent", "no_conviction", "financial_standing", "membership_period"] as const;
export type AttestationId = (typeof ATTESTATION_IDS)[number];

export const ATTESTATIONS: { id: AttestationId; label: string; source: string }[] = [
  { id: "consent", label: "I have seen their written consent to stand.", source: "Not held in SEVS. Applying here is partial evidence; the SACCO holds the written consent." },
  { id: "no_conviction", label: "I know of no fraud or financial-crime conviction.", source: "Not held in SEVS." },
  { id: "financial_standing", label: "I have confirmed from SACCO records that they are paid up with no loan arrears.", source: "Dues and loan balances are not held in SEVS. Check the SACCO's financial records." },
  { id: "membership_period", label: "I have confirmed from SACCO records that they meet the minimum membership period.", source: "Membership start dates are not held in SEVS. Check the SACCO's records." },
];

export interface EligibilityCheck {
  id: string;
  label: string;
  status: "passed" | "failed" | "info"; // "info" never blocks and is never shown as a tick
  detail: string;
}

export interface EligibilityResult {
  passed: boolean;
  failures: string[];
  checks: EligibilityCheck[];
  attestations: typeof ATTESTATIONS;
}

// 409 whose message is safe to relay to the member, with each failure as an item.
// NOTE: assumes AppError(message, statusCode, errors?) like ValidationError uses.
export class CandidateIneligibleError extends AppError {
  constructor(failures: string[]) {
    super(`Cannot approve: ${failures.join(" ")}`, 409, failures.map((message) => ({ field: "eligibility", message })));
  }
}

const words = (s: string) => s.toLowerCase().replace(/_/g, " ");
const day = (d: Date) => d.toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Nairobi" });

// Facts computed from the linked member record. Unknown never passes: missing
// data is a failure with a corrective message.
export async function checkCandidateEligibility(
  memberId: string | null,
  client: Prisma.TransactionClient = prisma
): Promise<EligibilityResult> {
  const checks: EligibilityCheck[] = [];
  const add = (id: string, label: string, status: EligibilityCheck["status"], detail: string) => checks.push({ id, label, status, detail });

  const user = memberId ? await client.user.findUnique({ where: { id: memberId } }) : null;
  if (!memberId) {
    add("linked", "Linked to a member", "failed", "This candidate is not linked to a member account. Only members who applied themselves can be approved.");
  } else if (!user) {
    add("linked", "Linked to a member", "failed", "The linked member account no longer exists.");
  } else {
    add("linked", "Linked to a member", "passed", `Linked to ${user.fullName}${user.membershipNumber ? ` (${user.membershipNumber})` : ""}.`);
    add(
      "account", "Account active",
      user.status === "ACTIVE" ? "passed" : "failed",
      user.status === "ACTIVE" ? "Sign-in account is active." : `The member's account is ${words(user.status)}.`
    );
    add(
      "staff", "Member, not staff",
      user.role === "MEMBER" ? "passed" : "failed",
      user.role === "MEMBER" ? "Member account, not a staff account." : `This is a staff account (${words(user.role)}). Staff cannot stand as candidates.`
    );
    add(
      "membership", "SACCO membership",
      user.membershipStatus === "ACTIVE" ? "passed" : "failed",
      user.membershipStatus === null
        ? "The SACCO membership status is not recorded. Run a membership sync first."
        : user.membershipStatus === "ACTIVE"
          ? `SACCO membership is active${user.lastSyncedAt ? ` (last synced ${day(user.lastSyncedAt)})` : ""}.`
          : `SACCO membership is ${words(user.membershipStatus)}.`
    );
    const earlier = await client.candidate.findMany({
      where: { memberId, status: "REJECTED" }, take: 5, include: { election: { select: { name: true } } },
    });
    add(
      "earlier", "Earlier applications", "info",
      earlier.length
        ? `Rejected in an earlier election: ${earlier.map((c) => c.election.name).join(", ")}. Reasons are free text, so check them before deciding.`
        : "No rejected applications recorded in SEVS."
    );
  }

  const failures = checks.filter((c) => c.status === "failed").map((c) => c.detail);
  return { passed: failures.length === 0, failures, checks, attestations: ATTESTATIONS };
}