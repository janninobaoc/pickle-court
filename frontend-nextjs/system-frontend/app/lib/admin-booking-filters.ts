import type { AdminBooking, AdminBookingStatus } from "./admin-bookings-api";

export type AdminBookingFilters = {
  search: string;
  status: "all" | AdminBookingStatus;
  courtId: string;
  fromDate: string;
  toDate: string;
};

/** Filter only the records passed in; callers must scope this to the loaded API page. */
export function filterAdminBookings(bookings: AdminBooking[], filters: AdminBookingFilters): AdminBooking[] {
  const query = filters.search.trim().toLocaleLowerCase();

  return bookings.filter((booking) => {
    const searchText = [
      String(booking.id),
      `bk-${booking.id}`,
      booking.user?.name ?? "",
      booking.user?.email ?? "",
      booking.court?.name ?? "",
    ].join(" ").toLocaleLowerCase();

    return (!query || searchText.includes(query)) &&
      (filters.status === "all" || booking.status === filters.status) &&
      (!filters.courtId || String(booking.court?.id ?? "") === filters.courtId) &&
      (!filters.fromDate || booking.booking_date >= filters.fromDate) &&
      (!filters.toDate || booking.booking_date <= filters.toDate);
  });
}
