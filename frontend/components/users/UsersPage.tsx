"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  Plus,
  Search,
  ShieldCheck,
} from "lucide-react";
import clsx from "clsx";
import type { User, UserRole, UserStatus } from "@/types/api";
import { useAuth } from "@/contexts/AuthContext";
import { useUserList } from "@/hooks/useUsers";
import { formatRoleLabel } from "@/lib/format";
import { getApiErrorMessage } from "@/services/api/errors";
import { Topbar } from "@/components/layout/Topbar";
import { ToneBadge } from "@/components/voter/ElectionStatusBadge";
import {
  EmptyState,
  ErrorPanel,
  LoadingCards,
} from "@/components/ui/LoadState";
import { CreateStaffForm } from "@/components/users/CreateStaffForm";
import { UserManagePanel } from "@/components/users/UserManagePanel";
import { userStatusDisplay } from "@/components/users/userDisplay";

// Accounts, for election administrators: find someone, add staff, suspend or
// reactivate, and request role changes or two-factor resets (which another
// administrator approves).
export function UsersPage() {
  const { user: me } = useAuth();
  const ids = { search: useId(), role: useId(), status: useId() };
  // ?search= comes from the top-bar search (a person's email).
  const asked = useSearchParams().get("search") ?? "";
  const [typed, setTyped] = useState(asked);
  const [search, setSearch] = useState(asked);
  const [role, setRole] = useState<UserRole | "">("");
  const [status, setStatus] = useState<UserStatus | "">("");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Search after a short pause in typing, from the first page.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(typed.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [typed]);

  const list = useUserList({
    search,
    role: role || undefined,
    status: status || undefined,
    page,
  });

  // Arriving from the top-bar search: fill the box, and open the account if
  // it is the only match.
  const opened = useRef("");
  useEffect(() => {
    if (asked) setTyped(asked);
  }, [asked]);
  useEffect(() => {
    const users = list.data?.users;
    if (
      asked &&
      search === asked &&
      opened.current !== asked &&
      users?.length === 1
    ) {
      opened.current = asked;
      setOpenId(users[0].id);
    }
  }, [asked, search, list.data]);

  if (!me) return null;
  if (me.role !== "ELECTION_ADMINISTRATOR") {
    return (
      <>
        <Topbar title="Users" subtitle="" />
        <div className="p-4 sm:p-8">
          <ErrorPanel
            message="Only election administrators can manage accounts."
            backHref="/dashboard"
            backLabel="Back to dashboard"
          />
        </div>
      </>
    );
  }

  const users = list.data?.users ?? [];
  const pg = list.data?.pagination;
  const filtered = !!(search || role || status);

  return (
    <>
      <Topbar
        title="Users"
        subtitle="Accounts, staff roles and two-factor sign-in"
      />
      <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-8">
        <p className="flex items-start gap-2 rounded-xl border border-[var(--sevs-border)] bg-white px-4 py-3 text-sm text-[var(--sevs-text-body)]">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sevs-navy)]"
            aria-hidden="true"
          />
          <span>
            Giving or changing a staff role, and resetting someone&apos;s
            two-factor sign-in, need approval from{" "}
            <strong>another administrator</strong>. Suspending an account takes
            effect at once.
          </span>
        </p>

        <div aria-live="polite">
          {notice && (
            <p className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              {notice}
            </p>
          )}
        </div>

        {/* Find and add */}
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[14rem] flex-1">
            <label
              htmlFor={ids.search}
              className="mb-1 block text-xs font-bold text-[var(--sevs-navy)]"
            >
              Find an account
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sevs-text-muted)]"
                aria-hidden="true"
              />
              <input
                id={ids.search}
                type="search"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="Name, email or membership number"
                className="w-full rounded-lg border border-[var(--sevs-border)] bg-white py-2.5 pl-9 pr-3 text-sm focus:border-[var(--sevs-navy)] focus:outline-none focus:ring-2 focus:ring-[var(--sevs-navy)]/20"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor={ids.role}
              className="mb-1 block text-xs font-bold text-[var(--sevs-navy)]"
            >
              Role
            </label>
            <select
              id={ids.role}
              value={role}
              onChange={(e) => {
                setRole(e.target.value as UserRole | "");
                setPage(1);
              }}
              className="rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2.5 text-sm"
            >
              <option value="">All roles</option>
              <option value="MEMBER">Member</option>
              <option value="ELECTION_OFFICER">Election Officer</option>
              <option value="ELECTION_ADMINISTRATOR">Administrator</option>
              <option value="AUDITOR">Auditor</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={ids.status}
              className="mb-1 block text-xs font-bold text-[var(--sevs-navy)]"
            >
              Status
            </label>
            <select
              id={ids.status}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as UserStatus | "");
                setPage(1);
              }}
              className="rounded-lg border border-[var(--sevs-border)] bg-white px-3 py-2.5 text-sm"
            >
              <option value="">Any status</option>
              <option value="ACTIVE">Active</option>
              <option value="PENDING_ACTIVATION">
                Waiting / not registered
              </option>
              <option value="SUSPENDED">Suspended</option>
              <option value="DEACTIVATED">Deactivated</option>
            </select>
          </div>
          <button
            onClick={() => setAdding((a) => !a)}
            aria-expanded={adding}
            aria-controls="add-staff"
            className="flex items-center gap-1.5 rounded-lg bg-[var(--sevs-navy)] px-4 py-2.5 text-sm font-bold text-white hover:bg-[var(--sevs-navy-hover)]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Add staff account
          </button>
        </div>

        <div id="add-staff">
          {adding && <CreateStaffForm onClose={() => setAdding(false)} />}
        </div>

        {/* The list */}
        {list.isLoading && <LoadingCards count={4} label="Loading accounts…" />}
        {list.isError && (
          <ErrorPanel
            message={getApiErrorMessage(list.error)}
            onRetry={() => list.refetch()}
          />
        )}
        {list.isSuccess && users.length === 0 && (
          <EmptyState
            title={filtered ? "No accounts match" : "No accounts yet"}
          >
            {filtered
              ? "Try a different search or filter."
              : "Members appear after a membership sync."}
          </EmptyState>
        )}

        {users.length > 0 && (
          <section aria-labelledby="accounts-heading">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="accounts-heading"
                className="text-sm font-bold uppercase tracking-wide text-[var(--sevs-text-muted)]"
              >
                Accounts{" "}
                {pg && (
                  <span className="font-normal">
                    ({pg.totalCount.toLocaleString("en-KE")})
                  </span>
                )}
              </h2>
              {list.isFetching && !list.isLoading && (
                <span className="text-xs text-[var(--sevs-text-muted)]">
                  Updating…
                </span>
              )}
            </div>
            <ul className="divide-y divide-[var(--sevs-border)] overflow-hidden rounded-2xl border border-[var(--sevs-border)] bg-white shadow-sm">
              {users.map((u) => (
                <UserRow
                  key={u.id}
                  user={u}
                  me={me}
                  open={openId === u.id}
                  onToggle={() =>
                    setOpenId((id) => (id === u.id ? null : u.id))
                  }
                  onNotice={setNotice}
                />
              ))}
            </ul>

            {pg && pg.totalPages > 1 && (
              <nav
                aria-label="Pages"
                className="mt-4 flex items-center justify-between gap-3 text-sm"
              >
                <button
                  onClick={() => setPage((p) => p - 1)}
                  disabled={page <= 1}
                  className="rounded-lg border border-[var(--sevs-border)] px-3 py-2 font-bold text-[var(--sevs-navy)] hover:bg-gray-50 disabled:opacity-50"
                >
                  Previous
                </button>
                <span className="text-[var(--sevs-text-muted)]">
                  Page {pg.page} of {pg.totalPages}
                </span>
                <button
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page >= pg.totalPages}
                  className="rounded-lg border border-[var(--sevs-border)] px-3 py-2 font-bold text-[var(--sevs-navy)] hover:bg-gray-50 disabled:opacity-50"
                >
                  Next
                </button>
              </nav>
            )}
          </section>
        )}
      </div>
    </>
  );
}

function UserRow({
  user: u,
  me,
  open,
  onToggle,
  onNotice,
}: {
  user: User;
  me: User;
  open: boolean;
  onToggle: () => void;
  onNotice: (m: string) => void;
}) {
  const panelId = `user-${u.id}`;
  const st = userStatusDisplay(u);
  return (
    <li>
      <button
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-gray-50"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold text-[var(--sevs-navy)]">
            {u.fullName}
            {u.id === me.id && (
              <span className="ml-2 text-xs font-normal text-[var(--sevs-text-muted)]">
                (you)
              </span>
            )}
          </p>
          <p className="truncate text-sm text-[var(--sevs-text-muted)]">
            {u.email}
            {u.membershipNumber ? ` · ${u.membershipNumber}` : ""}
          </p>
        </div>
        <span className="hidden text-sm text-[var(--sevs-text-body)] sm:block">
          {formatRoleLabel(u.role)}
        </span>
        <ToneBadge {...st} />
        <ChevronDown
          className={clsx(
            "h-4 w-4 shrink-0 text-[var(--sevs-text-muted)] transition-transform",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
        <span className="sr-only">{open ? "Hide" : "Manage"}</span>
      </button>
      {open && (
        <div
          id={panelId}
          className="border-t border-[var(--sevs-border)] bg-[var(--sevs-bg)] px-4 py-4"
        >
          <p className="mb-3 text-sm text-[var(--sevs-text-body)] sm:hidden">
            Role: {formatRoleLabel(u.role)}
          </p>
          <UserManagePanel user={u} me={me} onNotice={onNotice} />
        </div>
      )}
    </li>
  );
}
