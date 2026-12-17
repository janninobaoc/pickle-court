"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import {
  AdminBookingsApiError,
  getAdminBookings,
  type AdminBooking,
  type AdminBookingStatus,
  type AdminBookingsResult,
} from "@/app/lib/admin-bookings-api";
import { AdminCourtsApiError, getAdminCourts } from "@/app/lib/admin-courts-api";
import { AdminDashboardApiError, getAdminDashboardSummary, type AdminBookingsGlobalSummary } from "@/app/lib/admin-dashboard-api";
import { formatBookingAmount, formatBookingDuration, formatBookingListDate, formatBookingListTime } from "@/app/lib/booking-display";
import type { ApiCourt } from "@/app/types/court";
import AdminBookingDetailsDialog, { BookingStatusBadge } from "./admin-booking-details-dialog";
import StatCard from "./stat-card";

const PER_PAGE = 6;

type StatusFilter = "all" | AdminBookingStatus;
type PageItem = number | "left-ellipsis" | "right-ellipsis";
type SelectedAdminBooking = { booking: AdminBooking; listing: AdminBookingsResult };
type InFlightSummaryRequest = {
  user: unknown;
  refreshUser: ReturnType<typeof useAuth>["refreshUser"];
  retry: number;
  promise: Promise<AdminBookingsGlobalSummary>;
};

function getPageItems(currentPage: number, lastPage: number): PageItem[] {
  if (lastPage <= 5) return Array.from({ length: lastPage }, (_, index) => index + 1);
  if (currentPage <= 3) return [1, 2, 3, "right-ellipsis", lastPage];
  if (currentPage >= lastPage - 2) return [1, "left-ellipsis", lastPage - 2, lastPage - 1, lastPage];
  return [1, "left-ellipsis", currentPage - 1, currentPage, currentPage + 1, "right-ellipsis", lastPage];
}

function getBookingErrorMessage(error: unknown) {
  return error instanceof AdminBookingsApiError
    ? error.message
    : "Unable to load bookings. Please try again.";
}

function getCourtErrorMessage(error: unknown) {
  if (error instanceof AdminCourtsApiError && error.status === 401) {
    return "Your authentication could not be verified. Please sign in again.";
  }
  if (error instanceof AdminCourtsApiError && error.status === 403) {
    return "You do not have permission to load the court list.";
  }
  return "Court options are unavailable right now.";
}

function SummarySkeleton() {
  return (
    <div role="status" aria-label="Loading booking summaries" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} aria-hidden="true" className="min-h-24 animate-pulse rounded-xl border border-border bg-white p-4">
          <div className="h-3 w-24 rounded bg-[#e9efeb]" />
          <div className="mt-4 h-6 w-16 rounded bg-[#e9efeb]" />
        </div>
      ))}
    </div>
  );
}

function TableSkeleton() {
  return (
    <div role="status" aria-label="Loading bookings" className="animate-pulse">
      <div className="mb-3 h-8 rounded-lg bg-[#f1f4f1]" />
      {Array.from({ length: PER_PAGE }, (_, index) => (
        <div key={index} aria-hidden="true" className="flex h-11 items-center gap-4 border-b border-border px-3">
          <span className="h-2.5 w-16 rounded bg-[#e9efeb]" />
          <span className="h-2.5 w-24 rounded bg-[#e9efeb]" />
          <span className="h-2.5 w-20 rounded bg-[#e9efeb]" />
          <span className="h-2.5 w-28 rounded bg-[#e9efeb]" />
        </div>
      ))}
      <span className="sr-only">Loading bookings...</span>
    </div>
  );
}

function BookingCardsSkeleton() {
  return (
    <div role="status" aria-label="Loading bookings" className="space-y-3 animate-pulse">
      {Array.from({ length: PER_PAGE }, (_, index) => (
        <div key={index} aria-hidden="true" className="rounded-lg border border-border p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="h-3 w-24 rounded bg-[#e9efeb]" />
            <span className="h-5 w-16 rounded-full bg-[#e9efeb]" />
          </div>
          <div className="mt-4 h-3 w-32 rounded bg-[#e9efeb]" />
          <div className="mt-2 h-3 w-44 max-w-full rounded bg-[#e9efeb]" />
          <div className="mt-4 grid grid-cols-2 gap-3">
            <span className="h-8 rounded bg-[#e9efeb]" />
            <span className="h-8 rounded bg-[#e9efeb]" />
            <span className="h-8 rounded bg-[#e9efeb]" />
            <span className="h-8 rounded bg-[#e9efeb]" />
          </div>
        </div>
      ))}
      <span className="sr-only">Loading bookings...</span>
    </div>
  );
}

export default function AdminBookingManagement() {
  const { user, refreshUser } = useAuth();
  const [bookingPage, setBookingPage] = useState<AdminBookingsResult | null>(null);
  const [bookingSummary, setBookingSummary] = useState<AdminBookingsGlobalSummary | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [courts, setCourts] = useState<ApiCourt[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingCourts, setIsLoadingCourts] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [courtsError, setCourtsError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [bookingRetry, setBookingRetry] = useState(0);
  const [summaryRetry, setSummaryRetry] = useState(0);
  const [courtRetry, setCourtRetry] = useState(0);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [courtFilter, setCourtFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedBooking, setSelectedBooking] = useState<SelectedAdminBooking | null>(null);
  const summaryRequestRef = useRef<InFlightSummaryRequest | null>(null);
  const detailsTriggerRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const normalizedSearch = search.trim();
    if (normalizedSearch === debouncedSearch) return;

    const timeout = setTimeout(() => {
      setIsLoading(true);
      setDebouncedSearch(normalizedSearch);
      setCurrentPage(1);
    }, 300);

    return () => clearTimeout(timeout);
  }, [debouncedSearch, search]);

  useEffect(() => {
    let cancelled = false;

    async function loadBookingPage() {
      try {
        const result = await getAdminBookings(PER_PAGE, currentPage, {
          search: debouncedSearch,
          status: statusFilter,
          courtId: courtFilter,
          fromDate,
          toDate,
        });
        if (cancelled) return;
        setBookingPage(result);
        setError(null);
      } catch (loadError) {
        if (cancelled) return;
        setBookingPage(null);
        setError(getBookingErrorMessage(loadError));
        if (loadError instanceof AdminBookingsApiError && loadError.status === 401) {
          void refreshUser();
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadBookingPage();

    return () => {
      cancelled = true;
    };
  }, [bookingRetry, courtFilter, currentPage, debouncedSearch, fromDate, refreshUser, statusFilter, toDate]);

  useEffect(() => {
    let cancelled = false;

    async function loadBookingSummary() {
      let request = summaryRequestRef.current;
      if (
        !request || request.user !== user || request.refreshUser !== refreshUser ||
        request.retry !== summaryRetry
      ) {
        const promise = getAdminDashboardSummary();
        request = { user, refreshUser, retry: summaryRetry, promise };
        summaryRequestRef.current = request;
        void promise.then(
          () => {
            if (summaryRequestRef.current === request) summaryRequestRef.current = null;
          },
          () => {
            if (summaryRequestRef.current === request) summaryRequestRef.current = null;
          },
        );
      }

      try {
        const result = await request.promise;
        if (cancelled) return;
        setBookingSummary(result);
        setSummaryError(null);
      } catch (loadError) {
        if (cancelled) return;
        setSummaryError(loadError instanceof Error
          ? loadError.message
          : "Unable to load booking summary. Please try again.");
        if (loadError instanceof AdminDashboardApiError && loadError.status === 401) {
          void refreshUser();
        }
      } finally {
        if (!cancelled) setIsLoadingSummary(false);
      }
    }

    void loadBookingSummary();

    return () => {
      cancelled = true;
    };
  }, [refreshUser, summaryRetry, user]);

  useEffect(() => {
    let cancelled = false;

    async function loadCourts() {
      try {
        const result = await getAdminCourts();
        if (cancelled) return;
        setCourts(result);
        setCourtsError(null);
      } catch (loadError) {
        if (cancelled) return;
        setCourts([]);
        setCourtsError(getCourtErrorMessage(loadError));
        if (loadError instanceof AdminCourtsApiError && loadError.status === 401) {
          void refreshUser();
        }
      } finally {
        if (!cancelled) setIsLoadingCourts(false);
      }
    }

    void loadCourts();

    return () => {
      cancelled = true;
    };
  }, [courtRetry, refreshUser]);

  const filtersActive = Boolean(search.trim() || statusFilter !== "all" || courtFilter || fromDate || toDate);
  const isSearchPending = search.trim() !== debouncedSearch;
  const isPageLoading = isLoading || isSearchPending;

  function resetPageIfNeeded() {
    if (currentPage !== 1) {
      setIsLoading(true);
      setCurrentPage(1);
    }
  }

  function resetFilters() {
    setIsLoading(true);
    setSearch("");
    setDebouncedSearch("");
    setStatusFilter("all");
    setCourtFilter("");
    setFromDate("");
    setToDate("");
    resetPageIfNeeded();
  }

  function retryBookings() {
    setIsLoading(true);
    setError(null);
    setBookingRetry((count) => count + 1);
  }

  function retrySummary() {
    setIsLoadingSummary(true);
    setSummaryError(null);
    setSummaryRetry((count) => count + 1);
  }

  function retryCourts() {
    setIsLoadingCourts(true);
    setCourtsError(null);
    setCourtRetry((count) => count + 1);
  }

  function changePage(nextPage: number) {
    const lastPage = bookingPage?.lastPage ?? 1;
    if (nextPage < 1 || nextPage > lastPage || nextPage === currentPage || isPageLoading) return;
    setIsLoading(true);
    setCurrentPage(nextPage);
  }

  const summaryStats = [
    { label: "All bookings", value: bookingSummary ? String(bookingSummary.total_bookings) : "—", detail: "Across all bookings", indicator: { label: "A", tone: "neutral" as const } },
    { label: "Pending", value: bookingSummary ? String(bookingSummary.pending_bookings) : "—", detail: "Across all bookings", indicator: { label: "P", tone: "pending" as const } },
    { label: "Confirmed", value: bookingSummary ? String(bookingSummary.confirmed_bookings) : "—", detail: "Across all bookings", indicator: { label: "C", tone: "confirmed" as const } },
    { label: "Cancelled", value: bookingSummary ? String(bookingSummary.cancelled_bookings) : "—", detail: "Across all bookings", indicator: { label: "X", tone: "cancelled" as const } },
  ];

  const pageItems = getPageItems(bookingPage?.currentPage ?? currentPage, bookingPage?.lastPage ?? 1);
  const bookings = bookingPage?.bookings ?? [];
  const currentSelectedBooking = selectedBooking?.listing === bookingPage
    ? bookingPage?.bookings.find((booking) => booking.id === selectedBooking.booking.id) ?? null
    : null;

  function openBookingDetails(booking: AdminBookingsResult["bookings"][number], trigger: HTMLButtonElement) {
    if (!bookingPage) return;
    detailsTriggerRef.current = trigger;
    setSelectedBooking({ booking, listing: bookingPage });
  }

  function handleBookingDetailsClose() {
    setSelectedBooking(null);
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {isLoadingSummary ? (
        <SummarySkeleton />
      ) : (
        <div>
          <section aria-label="Booking totals" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {summaryStats.map((stat) => <StatCard key={stat.label} {...stat} detail={bookingSummary ? stat.detail : "Unavailable"} />)}
          </section>
          {summaryError && (
            <div role="alert" className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <span>{summaryError}</span>
              <button
                type="button"
                onClick={retrySummary}
                className="min-h-9 rounded-lg px-2 font-semibold text-primary underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Retry summary
              </button>
            </div>
          )}
        </div>
      )}

      <section aria-label="Booking search and filters" className="rounded-xl border border-border bg-white p-3 sm:p-3.5">
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-[minmax(13rem,1.8fr)_minmax(9rem,0.9fr)_minmax(9rem,0.9fr)_minmax(14rem,1.6fr)_auto]">
          <label className="relative block min-w-0">
            <span className="sr-only">Search bookings by ID, customer, or court</span>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted">
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4 4" />
            </svg>
            <input
              ref={searchInputRef}
              type="search"
              value={search}
              maxLength={100}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search ID, customer, or court"
              className="min-h-10 w-full rounded-lg border border-border bg-white py-2 pl-9 pr-3 text-xs text-foreground outline-none placeholder:text-muted/75 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
            />
          </label>

          <label>
            <span className="sr-only">Filter by booking status</span>
            <select
              value={statusFilter}
              onChange={(event) => { setIsLoading(true); setStatusFilter(event.target.value as StatusFilter); resetPageIfNeeded(); }}
              className="min-h-10 w-full rounded-lg border border-border bg-[#f8faf7] px-3 text-xs text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>

          <label>
            <span className="sr-only">Filter by court</span>
            <select
              value={courtFilter}
              onChange={(event) => { setIsLoading(true); setCourtFilter(event.target.value); resetPageIfNeeded(); }}
              disabled={isLoadingCourts || Boolean(courtsError)}
              className="min-h-10 w-full rounded-lg border border-border bg-[#f8faf7] px-3 text-xs text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="">All courts</option>
              {courts.map((court) => <option key={court.id} value={String(court.id)}>{court.name}</option>)}
            </select>
          </label>

          <fieldset className="grid min-w-0 grid-cols-2 gap-2">
            <legend className="sr-only">Filter by booking date range</legend>
            <label>
              <span className="sr-only">From date</span>
              <input
                type="date"
                value={fromDate}
                onChange={(event) => { setIsLoading(true); setFromDate(event.target.value); resetPageIfNeeded(); }}
                className="min-h-10 w-full min-w-0 rounded-lg border border-border bg-[#f8faf7] px-2 text-xs text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
              />
            </label>
            <label>
              <span className="sr-only">To date</span>
              <input
                type="date"
                min={fromDate || undefined}
                value={toDate}
                onChange={(event) => { setIsLoading(true); setToDate(event.target.value); resetPageIfNeeded(); }}
                className="min-h-10 w-full min-w-0 rounded-lg border border-border bg-[#f8faf7] px-2 text-xs text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
              />
            </label>
          </fieldset>

          <button
            type="button"
            onClick={resetFilters}
            disabled={!filtersActive}
            className="min-h-10 rounded-lg px-3 text-xs font-semibold text-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-default disabled:opacity-50"
          >
            Reset
          </button>
        </div>
        <p className="mt-2 text-[10px] leading-4 text-muted">
          Search and filters apply across all bookings.
          {courtsError && <span> {courtsError} <button type="button" onClick={retryCourts} className="font-semibold text-primary underline">Retry court list</button></span>}
        </p>
      </section>

      <section aria-label="Bookings" className="overflow-hidden rounded-xl border border-border bg-white p-3 sm:p-3.5">
        {isPageLoading ? (
          <>
            <div className="xl:hidden"><BookingCardsSkeleton /></div>
            <div className="hidden xl:block"><TableSkeleton /></div>
          </>
        ) : error ? (
          <div role="alert" className="py-12 text-center">
            <p className="text-sm text-muted">{error}</p>
            <button
              type="button"
              onClick={retryBookings}
              className="mt-3 min-h-9 rounded-lg px-3 text-xs font-semibold text-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            <ul aria-label="Booking records" className="space-y-3 xl:hidden">
              {bookings.map((booking) => (
                <li key={booking.id}>
                  <article aria-labelledby={`booking-${booking.id}-title`} className="min-w-0 rounded-lg border border-border p-3 sm:p-4">
                    <header className="flex min-w-0 items-start justify-between gap-3">
                      <h2 id={`booking-${booking.id}-title`} className="min-w-0 break-words text-sm font-semibold text-primary">
                        <button
                          type="button"
                          aria-label={`View details for booking ${booking.reference}`}
                          aria-haspopup="dialog"
                          aria-controls="admin-booking-details-dialog"
                          onClick={(event) => openBookingDetails(booking, event.currentTarget)}
                          className="break-words rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          #{booking.reference}
                        </button>
                      </h2>
                      <BookingStatusBadge status={booking.status} />
                    </header>

                    <dl className="mt-4 grid min-w-0 gap-3">
                      <div className="min-w-0">
                        <dt className="text-[10px] font-medium uppercase tracking-wide text-muted">Customer</dt>
                        <dd className="mt-1 break-words text-sm font-medium text-foreground">
                          {booking.user?.name || "Customer unavailable"}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-medium uppercase tracking-wide text-muted">Customer email</dt>
                        <dd className="mt-1 break-words text-xs text-muted">
                          {booking.user?.email || "Email unavailable"}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-medium uppercase tracking-wide text-muted">Court</dt>
                        <dd className="mt-1 break-words text-sm text-foreground">
                          {booking.court?.name || "Court unavailable"}
                        </dd>
                      </div>
                    </dl>

                    <dl className="mt-4 grid min-w-0 grid-cols-2 gap-x-3 gap-y-4 border-t border-border pt-3">
                      <div className="col-span-2 min-w-0">
                        <dt className="text-[10px] font-medium uppercase tracking-wide text-muted">Booking date</dt>
                        <dd className="mt-1 break-words text-sm text-foreground">
                          {formatBookingListDate(booking.booking_date)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-medium uppercase tracking-wide text-muted">Start time</dt>
                        <dd className="mt-1 break-words text-sm text-foreground">
                          {formatBookingListTime(booking.start_time)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-medium uppercase tracking-wide text-muted">End time</dt>
                        <dd className="mt-1 break-words text-sm text-foreground">
                          {formatBookingListTime(booking.end_time)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-medium uppercase tracking-wide text-muted">Duration</dt>
                        <dd className="mt-1 break-words text-sm text-foreground">
                          {formatBookingDuration(booking.start_time, booking.end_time)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-medium uppercase tracking-wide text-muted">Amount</dt>
                        <dd className="mt-1 break-words text-sm font-semibold text-foreground">
                          {formatBookingAmount(booking.total_amount)}
                        </dd>
                      </div>
                    </dl>
                  </article>
                </li>
              ))}
            </ul>

            <div className="hidden max-w-full overflow-x-auto rounded-lg xl:block">
              <table className="w-full min-w-[58rem] table-fixed border-collapse text-left">
                <caption className="sr-only">Paginated booking records</caption>
                <colgroup>
                  <col className="w-[12%]" />
                  <col className="w-[18%]" />
                  <col className="w-[13%]" />
                  <col className="w-[20%]" />
                  <col className="w-[10%]" />
                  <col className="w-[12%]" />
                  <col className="w-[15%]" />
                </colgroup>
                <thead className="bg-[#f1f4f1] text-[9px] uppercase tracking-wide text-muted">
                  <tr>
                    <th scope="col" className="rounded-l-lg px-3 py-3 font-medium">Booking ID</th>
                    <th scope="col" className="px-3 py-3 font-medium">Customer</th>
                    <th scope="col" className="px-3 py-3 font-medium">Court</th>
                    <th scope="col" className="px-3 py-3 font-medium">Date &amp; Time</th>
                    <th scope="col" className="px-3 py-3 font-medium">Duration</th>
                    <th scope="col" className="px-3 py-3 font-medium">Amount</th>
                    <th scope="col" className="rounded-r-lg px-3 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-[10px]">
                  {bookings.map((booking) => (
                    <tr key={booking.id}>
                      <td className="whitespace-nowrap px-3 py-3 font-semibold text-primary">
                        <button
                          type="button"
                          aria-label={`View details for booking ${booking.reference}`}
                          aria-haspopup="dialog"
                          aria-controls="admin-booking-details-dialog"
                          onClick={(event) => openBookingDetails(booking, event.currentTarget)}
                          className="rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          #{booking.reference}
                        </button>
                      </td>
                      <td className="truncate px-3 py-3 font-medium text-foreground" title={booking.user?.name || "Customer unavailable"}>
                        {booking.user?.name || "Customer unavailable"}
                      </td>
                      <td className="truncate px-3 py-3 text-muted" title={booking.court?.name || "Court unavailable"}>
                        {booking.court?.name || "Court unavailable"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-muted">
                        {formatBookingListDate(booking.booking_date)} · {formatBookingListTime(booking.start_time)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-muted">
                        {formatBookingDuration(booking.start_time, booking.end_time)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-medium text-foreground">
                        {formatBookingAmount(booking.total_amount)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <BookingStatusBadge status={booking.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {bookings.length === 0 && (
              <div className="py-10 text-center">
                <p className="text-sm font-medium text-foreground">
                  {bookingPage?.total === 0
                    ? filtersActive ? "No bookings match your filters." : "No bookings yet."
                    : "No bookings found on this page."}
                </p>
                {filtersActive && (
                  <button type="button" onClick={resetFilters} className="mt-2 min-h-9 rounded-lg px-3 text-xs font-semibold text-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                    Reset filters
                  </button>
                )}
              </div>
            )}

            <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-[10px] text-muted">
                <p>Showing {bookingPage?.from ?? 0}–{bookingPage?.to ?? 0} of {bookingPage?.total ?? 0} bookings</p>
              </div>
              <nav aria-label="Booking pagination" className="flex w-full flex-wrap items-center justify-center gap-1 sm:w-auto sm:justify-end">
                <button
                  type="button"
                  aria-label="Previous page"
                  onClick={() => changePage((bookingPage?.currentPage ?? currentPage) - 1)}
                  disabled={isPageLoading || (bookingPage?.currentPage ?? currentPage) <= 1}
                  className="grid size-10 place-items-center rounded-lg text-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ‹
                </button>
                {pageItems.map((item, index) => typeof item === "number" ? (
                  <button
                    key={item}
                    type="button"
                    aria-label={`Page ${item}`}
                    aria-current={item === (bookingPage?.currentPage ?? currentPage) ? "page" : undefined}
                    onClick={() => changePage(item)}
                    disabled={isPageLoading}
                    className={`grid size-10 place-items-center rounded-lg text-[10px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:cursor-wait ${item === (bookingPage?.currentPage ?? currentPage) ? "bg-[#e6f0e9] font-semibold text-primary" : "text-foreground hover:bg-primary/5"}`}
                  >
                    {item}
                  </button>
                ) : <span key={`${item}-${index}`} aria-hidden="true" className="px-1 text-xs text-muted">…</span>)}
                <button
                  type="button"
                  aria-label="Next page"
                  onClick={() => changePage((bookingPage?.currentPage ?? currentPage) + 1)}
                  disabled={isPageLoading || (bookingPage?.currentPage ?? currentPage) >= (bookingPage?.lastPage ?? 1)}
                  className="grid size-10 place-items-center rounded-lg text-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ›
                </button>
              </nav>
            </div>
          </>
        )}
      </section>
      <AdminBookingDetailsDialog
        open={currentSelectedBooking !== null}
        booking={currentSelectedBooking}
        returnFocusRef={detailsTriggerRef}
        fallbackFocusRef={searchInputRef}
        onRequestClose={handleBookingDetailsClose}
      />
    </div>
  );
}
