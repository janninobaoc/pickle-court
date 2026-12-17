import type { AdminDashboardRecentBooking } from "@/app/lib/admin-dashboard-api";
import { formatBookingListDate, formatBookingListTime } from "../lib/booking-display";

type RecentBookingsTableProps = {
  bookings: AdminDashboardRecentBooking[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
};

const statusStyles: Record<AdminDashboardRecentBooking["status"], string> = {
  confirmed: "bg-[#e5f5ec] text-[#087443]",
  pending: "bg-[#fff2d6] text-[#9a5b00]",
  cancelled: "bg-[#fde9e8] text-[#b42318]",
};

export default function RecentBookingsTable({
  bookings,
  isLoading,
  error,
  onRetry,
}: RecentBookingsTableProps) {
  return (
    <section aria-labelledby="latest-bookings-title" className="min-w-0 overflow-hidden rounded-xl border border-border bg-white p-3.5 sm:p-4">
      <div className="mb-3">
        <h2 id="latest-bookings-title" className="text-sm font-semibold text-foreground">Latest bookings</h2>
        <p className="mt-1 text-[10px] text-muted">Most recently created reservations</p>
      </div>
      {isLoading ? (
        <p role="status" className="rounded-lg bg-[#f1f4f1] px-3 py-8 text-center text-xs text-muted">
          Loading recent bookings...
        </p>
      ) : error ? (
        <div role="alert" className="rounded-lg bg-[#f8faf7] px-3 py-6 text-center">
          <p className="text-xs text-muted">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 min-h-9 rounded-lg px-3 text-xs font-semibold text-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Try again
          </button>
        </div>
      ) : bookings.length === 0 ? (
        <p className="rounded-lg bg-[#f8faf7] px-3 py-8 text-center text-xs text-muted">
          No bookings yet.
        </p>
      ) : (
        <div className="max-w-full overflow-x-auto rounded-lg">
          <table className="w-full min-w-[37rem] border-collapse text-left">
            <caption className="sr-only">The five latest-created bookings</caption>
            <thead className="bg-[#f1f4f1] text-[9px] uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="rounded-l-lg px-3 py-2.5 font-medium">Booking</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Customer</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Court</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Date &amp; Time</th>
                <th scope="col" className="rounded-r-lg px-3 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-[10px]">
              {bookings.map((booking) => (
                <tr key={booking.id}>
                  <td className="whitespace-nowrap px-3 py-3 font-semibold text-primary">#BK-{booking.id}</td>
                  <td className="max-w-32 truncate px-3 py-3 font-medium text-foreground">
                    {booking.user?.name || "Customer unavailable"}
                  </td>
                  <td className="max-w-28 truncate px-3 py-3 text-muted">
                    {booking.court?.name || "Court unavailable"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-muted">
                    {formatBookingListDate(booking.booking_date)} · {formatBookingListTime(booking.start_time)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <span className={`inline-flex min-h-5 items-center rounded-full px-2 py-0.5 text-[9px] font-medium ${statusStyles[booking.status]}`}>
                      {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
