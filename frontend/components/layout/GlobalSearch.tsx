"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import clsx from "clsx";
import type { UserRole } from "@/types/api";
import {
  MIN_QUERY,
  useGlobalSearch,
  type SearchGroup,
  type SearchResult,
} from "@/hooks/useGlobalSearch";

const PLACEHOLDER: Record<UserRole, string> = {
  MEMBER: "Search elections and pages",
  ELECTION_OFFICER: "Search elections and pages",
  ELECTION_ADMINISTRATOR: "Search people, elections, audit log",
  AUDITOR: "Search elections, audit log, pages",
};

// The top-bar search as an accessible combobox: type at least two letters,
// move through results with the arrow keys, Enter opens one, Escape closes
// the list. The number of results is announced. `onDone` lets the phone
// overlay close itself after a choice.
export function GlobalSearch({
  role,
  autoFocus,
  onDone,
  inline,
}: {
  role: UserRole;
  autoFocus?: boolean;
  onDone?: () => void;
  inline?: boolean; // results flow under the box (phone overlay) instead of a dropdown
}) {
  const router = useRouter();
  const id = useId();
  const listId = `${id}-list`;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const { results, loading, active: searching } = useGlobalSearch(query, role);
  const showList = open && searching;

  // Close when clicking elsewhere.
  useEffect(() => {
    if (!showList || inline) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [showList, inline]);

  // A new list starts with nothing highlighted.
  useEffect(() => setActive(-1), [query]);

  function choose(r: SearchResult) {
    setQuery("");
    setOpen(false);
    onDone?.();
    router.push(r.href);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && results.length) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp" && results.length) {
      e.preventDefault();
      setActive((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (e.key === "Enter" && showList) {
      e.preventDefault();
      const r =
        results[active] ?? (results.length === 1 ? results[0] : undefined);
      if (r) choose(r);
    } else if (e.key === "Escape") {
      if (showList) {
        e.stopPropagation();
        setOpen(false);
      } else {
        setQuery("");
        onDone?.();
      }
    }
  }

  const groups = results.reduce<
    [SearchGroup, { r: SearchResult; i: number }[]][]
  >((acc, r, i) => {
    const g = acc.find(([name]) => name === r.group);
    if (g) g[1].push({ r, i });
    else acc.push([r.group, [{ r, i }]]);
    return acc;
  }, []);
  const status = !searching
    ? ""
    : loading && results.length === 0
      ? "Searching…"
      : results.length === 0
        ? `No results for ${query.trim()}`
        : `${results.length} result${results.length === 1 ? "" : "s"}. Use the up and down arrows to choose.`;

  return (
    <div ref={boxRef} className="relative">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sevs-text-muted)]"
        aria-hidden="true"
      />
      <input
        type="search"
        role="combobox"
        aria-label="Search"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          showList && active >= 0 ? `${id}-opt-${active}` : undefined
        }
        autoFocus={autoFocus}
        autoComplete="off"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={PLACEHOLDER[role]}
        className="w-full rounded-lg border border-[var(--sevs-border)] bg-white py-2.5 pl-9 pr-3 text-sm focus:border-[var(--sevs-navy)] focus:outline-none focus:ring-2 focus:ring-[var(--sevs-navy)]/20"
      />
      <p className="sr-only" aria-live="polite">
        {showList ? status : ""}
      </p>

      <div
        className={clsx(
          !showList && "hidden",
          inline
            ? "mt-2"
            : "absolute inset-x-0 top-full z-50 mt-2 max-h-[26rem] overflow-y-auto rounded-xl border border-[var(--sevs-border)] bg-white py-1 shadow-lg",
        )}
      >
        {showList && results.length === 0 && (
          <p className="px-4 py-5 text-center text-sm text-[var(--sevs-text-body)]">
            {loading
              ? "Searching…"
              : query.trim().length >= MIN_QUERY
                ? `Nothing matches “${query.trim()}”.`
                : ""}
          </p>
        )}
        <ul id={listId} role="listbox" aria-label="Search results">
          {showList &&
            groups.map(([group, items]) => (
              <li key={group} role="presentation">
                <p
                  id={`${id}-${group}`}
                  role="presentation"
                  className="px-4 pb-1 pt-3 text-xs font-bold text-[var(--sevs-text-muted)]"
                >
                  {group}
                </p>
                <ul role="group" aria-labelledby={`${id}-${group}`}>
                  {items.map(({ r, i }) => (
                    <li
                      key={`${r.group}-${r.id}`}
                      id={`${id}-opt-${i}`}
                      role="option"
                      aria-selected={i === active}
                      onMouseDown={(e) => e.preventDefault()} // keep focus in the box
                      onClick={() => choose(r)}
                      onMouseEnter={() => setActive(i)}
                      className={clsx(
                        "cursor-pointer px-4 py-2",
                        i === active && "bg-[var(--sevs-bg)]",
                      )}
                    >
                      <span className="block text-sm font-semibold text-[var(--sevs-navy)]">
                        {r.label}
                      </span>
                      {r.detail && (
                        <span className="block text-xs text-[var(--sevs-text-body)]">
                          {r.detail}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
        </ul>
      </div>
    </div>
  );
}
