"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { UserRole } from "@/types/api";
import { useElectionList } from "@/hooks/useElections";
import * as usersService from "@/services/users.service";
import { NAV_CONFIG } from "@/components/layout/RoleSidebar";
import { actionLabel } from "@/lib/auditActions";
import { formatDateTime } from "@/lib/electionStatus";
import { formatRoleLabel } from "@/lib/format";
import { staffStage, STAFF_STAGE_DISPLAY } from "@/lib/staffElectionStatus";

export type SearchGroup = "Pages" | "Elections" | "People" | "Audit log";
export interface SearchResult {
  id: string;
  group: SearchGroup;
  label: string;
  detail?: string;
  href: string;
}

const MAX_PER_GROUP = 5;
export const MIN_QUERY = 2;

// Other words people use for a page.
const PAGE_WORDS: Record<string, string> = {
  "/profile": "account password two-factor 2fa authenticator backup codes",
  "/my-voting-activity": "history voted ballots",
  "/elections": "vote ballot voting",
  "/approvals": "dat sign-off requests",
  "/audit-logs": "trail tamper export csv",
  "/ai-governance": "insights flags risk copilot",
  "/users": "accounts staff members roles",
  "/membership-sync": "import csv register list",
  "/settings": "configuration approvals minimum reminder assistant",
  "/reports": "print pdf summary",
};

// Audit action codes an auditor can jump to, by plain-English name.
const AUDIT_CODES = [
  "LOGIN_FAILED",
  "LOGIN_BLOCKED",
  "REFRESH_TOKEN_REUSE_DETECTED",
  "MFA_VERIFICATION_FAILED",
  "MFA_RESET_BY_ADMIN",
  "PASSWORD_CHANGED",
  "USER_ROLE_CHANGED",
  "ADMIN_ACCOUNT_CREATED",
  "USER_UPDATED_BY_ADMIN",
  "SETTINGS_CHANGED",
  "MEMBERSHIP_SYNC_COMPLETED",
  "ELECTION_CREATED",
  "ELECTION_APPROVED",
  "ELECTION_ACTIVATED",
  "ELECTION_RESCHEDULED",
  "ELECTION_CANCELLED",
  "ELECTION_CLOSED",
  "CANDIDATE_APPROVED",
  "CANDIDATE_REJECTED",
  "RESULTS_PUBLISHED",
  "APPROVAL_REQUESTED",
  "APPROVAL_EXECUTED",
  "APPROVAL_REJECTED",
  "AUDIT_CHAIN_VERIFIED",
  "AUDIT_LOG_EXPORTED",
  "VOTE_CAST",
];

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

// The top-bar search. Each role only gets results it can open:
// - everyone: their own pages, and the elections they can see;
// - administrators: people (searched on the server by name or email);
// - administrators and auditors: audit-log actions, by name.
export function useGlobalSearch(query: string, role: UserRole | undefined) {
  const q = query.trim().toLowerCase();
  const active = !!role && q.length >= MIN_QUERY;
  const elections = useElectionList(active);
  const typed = useDebounced(q, 250);
  const isAdmin = role === "ELECTION_ADMINISTRATOR";
  const people = useQuery({
    queryKey: ["users", "search", typed],
    queryFn: () =>
      usersService.listUsers({ search: typed, pageSize: MAX_PER_GROUP }),
    enabled: isAdmin && typed.length >= MIN_QUERY,
    staleTime: 30_000,
  });

  const results = useMemo<SearchResult[]>(() => {
    if (!active || !role) return [];
    const has = (...xs: (string | null | undefined)[]) =>
      xs.some((x) => x?.toLowerCase().includes(q));
    const out: SearchResult[] = [];

    for (const p of NAV_CONFIG[role].items
      .filter((i) => has(i.label, PAGE_WORDS[i.href]))
      .slice(0, MAX_PER_GROUP)) {
      out.push({ id: p.href, group: "Pages", label: p.label, href: p.href });
    }

    const staff = role !== "MEMBER";
    for (const e of (elections.data ?? [])
      .filter((e) => has(e.name, e.description))
      .slice(0, MAX_PER_GROUP)) {
      out.push({
        id: e.id,
        group: "Elections",
        label: e.name,
        detail: staff
          ? STAFF_STAGE_DISPLAY[staffStage(e)].label
          : `Voting ${formatDateTime(e.startDate)} to ${formatDateTime(e.endDate)}`,
        href: `/elections/${e.id}`,
      });
    }

    if (isAdmin && typed === q) {
      for (const u of people.data?.users ?? []) {
        out.push({
          id: u.id,
          group: "People",
          label: u.fullName,
          detail: `${formatRoleLabel(u.role)}, ${u.email}`,
          href: `/users?search=${encodeURIComponent(u.email)}`,
        });
      }
    }

    if (role === "AUDITOR" || isAdmin) {
      for (const code of AUDIT_CODES.filter((c) =>
        has(actionLabel(c), c.replace(/_/g, " ")),
      ).slice(0, MAX_PER_GROUP)) {
        out.push({
          id: code,
          group: "Audit log",
          label: actionLabel(code),
          detail: "Show these entries",
          href: `/audit-logs?action=${code}`,
        });
      }
    }
    return out;
  }, [active, role, q, elections.data, isAdmin, typed, people.data]);

  const loading =
    active &&
    (elections.isLoading || (isAdmin && (typed !== q || people.isFetching)));
  return { results, loading, active };
}
