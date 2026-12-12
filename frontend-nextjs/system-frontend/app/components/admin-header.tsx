"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { useLogout } from "@/app/hooks/use-logout";

type AdminHeaderProps = { onMenuClick: () => void };

function getAdminInitials(name: string | undefined) {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];

  if (parts.length === 0) return "A";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();

  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function AdminHeader({ onMenuClick }: AdminHeaderProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { isLoggingOut, handleLogout } = useLogout();
  const [openPopover, setOpenPopover] = useState<"notifications" | "profile" | null>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const notificationButtonRef = useRef<HTMLButtonElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const adminSections = [
    { href: "/admin/bookings", label: "Bookings" },
    { href: "/admin/courts", label: "Courts" },
    { href: "/admin/customers", label: "Customers" },
  ];
  const currentPage = pathname === "/admin"
    ? "Overview"
    : adminSections.find(({ href }) => pathname === href || pathname.startsWith(`${href}/`))?.label ?? "Overview";

  useEffect(() => {
    if (!openPopover) return;

    function handleOutsidePointer(event: PointerEvent) {
      if (event.target instanceof Node && !controlsRef.current?.contains(event.target)) {
        setOpenPopover(null);
      }
    }

    function handlePopoverKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;

      setOpenPopover(null);
      if (openPopover === "notifications") notificationButtonRef.current?.focus();
      if (openPopover === "profile") profileButtonRef.current?.focus();
    }

    document.addEventListener("pointerdown", handleOutsidePointer);
    document.addEventListener("keydown", handlePopoverKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointer);
      document.removeEventListener("keydown", handlePopoverKeyDown);
    };
  }, [openPopover]);

  function togglePopover(popover: "notifications" | "profile") {
    setOpenPopover((current) => current === popover ? null : popover);
  }

  return (
    <header className="sticky top-0 z-20 flex min-h-20 items-center justify-between border-b border-border bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open admin navigation"
          aria-controls="admin-sidebar"
          className="grid size-10 place-items-center rounded-xl border border-border text-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:hidden"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-5">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex min-w-0 items-center gap-2 overflow-hidden text-xs">
            <li className="shrink-0">
              <Link
                href="/admin"
                className="font-medium text-muted hover:text-foreground focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Administration
              </Link>
            </li>
            <li aria-hidden="true" className="shrink-0 text-muted">
              <svg viewBox="0 0 16 16" fill="none" className="size-3" aria-hidden="true">
                <path d="m6 3 5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </li>
            <li className="min-w-0">
              <span aria-current="page" className="block truncate font-semibold text-foreground">
                {currentPage}
              </span>
            </li>
          </ol>
        </nav>
      </div>
      <div ref={controlsRef} className="relative flex shrink-0 items-center gap-2">
        <button
          ref={notificationButtonRef}
          type="button"
          aria-label="Notifications"
          aria-haspopup="dialog"
          aria-expanded={openPopover === "notifications"}
          aria-controls="admin-notifications-popover"
          onClick={() => togglePopover("notifications")}
          className="grid size-10 place-items-center rounded-full border border-border bg-[#f8faf7] text-primary transition-colors hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="size-5">
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
          </svg>
        </button>
        <div
          id="admin-notifications-popover"
          role="dialog"
          aria-label="Notifications"
          hidden={openPopover !== "notifications"}
          className="absolute right-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-white p-4 text-sm text-muted shadow-[0_14px_36px_rgba(22,74,65,0.16)]"
        >
          Notifications aren&apos;t connected yet.
        </div>

        <button
          ref={profileButtonRef}
          type="button"
          aria-label={user?.name ? `Admin profile for ${user.name}` : "Admin profile"}
          aria-haspopup="dialog"
          aria-expanded={openPopover === "profile"}
          aria-controls="admin-profile-popover"
          onClick={() => togglePopover("profile")}
          className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-[#e6f0e9] text-xs font-semibold text-primary transition-colors hover:bg-[#dcebe1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {getAdminInitials(user?.name)}
        </button>
        <div
          id="admin-profile-popover"
          role="dialog"
          aria-label="Admin profile"
          hidden={openPopover !== "profile"}
          className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-border bg-white shadow-[0_14px_36px_rgba(22,74,65,0.16)]"
        >
          <div className="border-b border-border px-4 py-4">
            <p className="truncate text-sm font-semibold text-foreground">{user?.name || "Administrator"}</p>
            <p className="mt-1 truncate text-xs text-muted">{user?.email || "Email unavailable"}</p>
            <p className="mt-2 text-xs font-medium text-primary">
              {user?.role === "admin" ? "Administrator" : user?.role === "customer" ? "Customer" : "Role unavailable"}
            </p>
          </div>
          <div className="p-2">
            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={isLoggingOut}
              className="flex min-h-10 w-full items-center rounded-xl px-3 text-left text-sm font-semibold text-primary transition-colors hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoggingOut ? "Logging out..." : "Log Out"}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
