"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Bell, Menu, Search, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { formatRoleLabel } from "@/lib/format";
import { MobileNavDrawer } from "@/components/layout/MobileNavDrawer";
import { hidesBottomNav } from "@/components/layout/MobileBottomNav";
import { GlobalSearch } from "@/components/layout/GlobalSearch";
import { NotificationPanel } from "@/components/voter/NotificationPanel";
import {
  useMarkRead,
  useRecentNotifications,
  useUnreadCount,
} from "@/hooks/useNotifications";

interface TopbarProps {
  title: string;
  subtitle?: string;
}

// Page title, search (each role sees only what it can open), notifications
// and who is signed in.
export function Topbar({ title, subtitle }: TopbarProps) {
  const { user } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const showMenuButton = hidesBottomNav(usePathname());
  const [panelOpen, setPanelOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  const unreadCount = useUnreadCount(!!user).data ?? 0;
  const recent = useRecentNotifications(panelOpen);
  const markRead = useMarkRead();

  useEffect(() => {
    if (!panelOpen && !mobileSearchOpen) return;
    function handleClickOutside(e: MouseEvent) {
      if (bellRef.current && !bellRef.current.contains(e.target as Node))
        setPanelOpen(false);
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setPanelOpen(false);
        setMobileSearchOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [panelOpen, mobileSearchOpen]);

  return (
    <>
      <header className="flex items-center justify-between gap-3 border-b border-[var(--sevs-border)] bg-white px-4 py-4 sm:px-8 sm:py-5">
        <div className="flex min-w-0 items-center gap-3">
          {/* Phones use the bottom bar; the menu button only appears where
              that bar is hidden (the ballot), so there is always a way out. */}
          {showMenuButton && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="shrink-0 text-[var(--sevs-navy)] md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-6 w-6" aria-hidden="true" />
            </button>
          )}
          <div className="min-w-0">
            <h1 className="truncate text-xl font-extrabold text-[var(--sevs-navy)] sm:text-2xl">
              {title}
            </h1>
            {subtitle && (
              <p className="truncate text-xs text-[var(--sevs-text-muted)] sm:text-sm">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {/* Desktop: inline search */}
        {user && (
          <div className="hidden w-80 shrink-0 lg:block">
            <GlobalSearch role={user.role} />
          </div>
        )}

        <div className="flex shrink-0 items-center gap-4 sm:gap-6">
          <button
            type="button"
            onClick={() => setMobileSearchOpen(true)}
            className="text-[var(--sevs-text-muted)] lg:hidden"
            aria-label="Search"
          >
            <Search className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="relative" ref={bellRef}>
            <button
              type="button"
              onClick={() => setPanelOpen((v) => !v)}
              className="relative"
              aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
              aria-expanded={panelOpen}
            >
              <Bell
                className="h-5 w-5 text-[var(--sevs-text-muted)]"
                aria-hidden="true"
              />
              {unreadCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -right-2 -top-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-none text-white ring-2 ring-white"
                >
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>
            {panelOpen && user && (
              <NotificationPanel
                notifications={recent.data}
                role={user.role}
                onOpen={(n) => {
                  if (!n.read) markRead.mutate(n.id);
                }}
                onClose={() => setPanelOpen(false)}
              />
            )}
          </div>

          <div className="hidden text-right sm:block">
            <p className="text-sm font-bold text-[var(--sevs-navy)]">
              {user?.fullName ?? "Guest"}
            </p>
            <p className="text-xs text-[var(--sevs-text-muted)]">
              {user ? formatRoleLabel(user.role) : "Not signed in"}
            </p>
          </div>
        </div>
      </header>

      {/* Phones and tablets: full-screen search */}
      {mobileSearchOpen && user && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search"
          className="fixed inset-0 z-50 overflow-y-auto bg-white lg:hidden"
        >
          <div className="flex items-start gap-2 px-4 py-4">
            <div className="flex-1">
              <GlobalSearch
                role={user.role}
                autoFocus
                inline
                onDone={() => setMobileSearchOpen(false)}
              />
            </div>
            <button
              type="button"
              onClick={() => setMobileSearchOpen(false)}
              aria-label="Close search"
              className="mt-2.5"
            >
              <X
                className="h-5 w-5 text-[var(--sevs-text-muted)]"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      )}

      {drawerOpen && (
        <MobileNavDrawer
          role={user?.role ?? "MEMBER"}
          onClose={() => setDrawerOpen(false)}
        />
      )}
    </>
  );
}
