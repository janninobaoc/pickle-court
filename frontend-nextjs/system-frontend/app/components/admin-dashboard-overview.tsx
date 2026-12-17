"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import {
  AdminDashboardApiError,
  getAdminDashboardSummary,
  type AdminDashboardSummary,
} from "../lib/admin-dashboard-api";
import RecentBookingsTable from "./recent-bookings-table";
import StatCard from "./stat-card";

function QuickActionIcon({ kind }: { kind: "bookings" | "courts" | "customers" }) {
  const iconPaths = {
    bookings: <><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M8 3v4M16 3v4M4 10h16M8 14h3M8 17h6" /></>,
    courts: <><rect x="3" y="4" width="18" height="16" rx="1" /><path d="M12 4v16M3 12h18" /></>,
    customers: <><circle cx="9" cy="8" r="3" /><path d="M3.5 20v-1.5A4.5 4.5 0 0 1 8 14h2a4.5 4.5 0 0 1 4.5 4.5V20M16 5.5a3 3 0 0 1 0 5.8M17 14h.5a4 4 0 0 1 4 4v2" /></>,
  };

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="size-4">
      {iconPaths[kind]}
    </svg>
  );
}

const quickActions = [
  { title: "Manage bookings", description: "Browse reservation records and statuses", href: "/admin/bookings", icon: "bookings" },
  { title: "Manage courts", description: "Edit court details and availability", href: "/admin/courts", icon: "courts" },
  { title: "View customers", description: "Customer directory is not available yet", href: "/admin/customers", icon: "customers" },
] as const;

export default function AdminDashboardOverview() {
  const { refreshUser } = useAuth();
  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      try {
        const result = await getAdminDashboardSummary();
        if (cancelled) return;
        setSummary(result);
        setError(null);
      } catch (loadError) {
        if (cancelled) return;
        setSummary(null);
        setError(loadError instanceof AdminDashboardApiError
          ? loadError.message
          : "Unable to load the dashboard summary. Please try again.");
        if (loadError instanceof AdminDashboardApiError && loadError.status === 401) {
          void refreshUser();
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadDashboard();

    return () => {
      cancelled = true;
    };
  }, [refreshUser, retryCount]);

  function retryDashboardLoad() {
    setIsLoading(true);
    setSummary(null);
    setError(null);
    setRetryCount((count) => count + 1);
  }

  const stats = [
    {
      label: "Total Bookings",
      value: summary ? String(summary.total_bookings) : "—",
      detail: isLoading ? "Loading dashboard summary..." : error ? "Unavailable" : "Across the platform",
    },
    {
      label: "Pending Bookings",
      value: summary ? String(summary.pending_bookings) : "—",
      detail: isLoading ? "Loading dashboard summary..." : error ? "Unavailable" : "Awaiting scheduled status progression",
    },
    {
      label: "Today's Bookings",
      value: summary ? String(summary.today_bookings) : "—",
      detail: isLoading ? "Loading dashboard summary..." : error ? "Unavailable" : "Scheduled for today",
    },
    {
      label: "Court Availability",
      value: summary ? `${summary.available_courts} / ${summary.total_courts} courts` : "—",
      detail: isLoading ? "Loading dashboard summary..." : error ? "Unavailable" : "Currently available",
    },
  ];

  return (
    <div className="space-y-6 sm:space-y-7">
      <section aria-labelledby="dashboard-stats-title">
        <div className="mb-5">
          <h1 id="dashboard-stats-title" className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Dashboard Overview
          </h1>
          <p className="mt-1 text-sm text-muted">
            Here&apos;s what&apos;s happening at your facility today.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => <StatCard key={stat.label} {...stat} />)}
        </div>
      </section>

      <div className="grid items-stretch gap-4 xl:grid-cols-[minmax(0,2.25fr)_minmax(15rem,1fr)]">
        <RecentBookingsTable
          bookings={summary?.recent_bookings ?? []}
          isLoading={isLoading}
          error={error}
          onRetry={retryDashboardLoad}
        />

        <section aria-labelledby="quick-actions-title" className="min-w-0 rounded-xl border border-border bg-white p-4">
          <h2 id="quick-actions-title" className="text-sm font-semibold text-foreground">Quick actions</h2>
          <div className="mt-1 divide-y divide-border">
            {quickActions.map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className="flex min-w-0 items-center gap-3 rounded-lg py-4 transition-colors hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#e6f0e9] text-primary">
                  <QuickActionIcon kind={action.icon} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-foreground">{action.title}</span>
                  <span className="mt-1 block text-[10px] leading-4 text-muted">{action.description}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
