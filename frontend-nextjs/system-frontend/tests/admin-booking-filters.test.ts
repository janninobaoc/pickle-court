import { describe, expect, it } from "vitest";
import { filterAdminBookings } from "../app/lib/admin-booking-filters";
import type { AdminBooking } from "../app/lib/admin-bookings-api";

const bookings: AdminBooking[] = [
  {
    id: 1047,
    booking_date: "2026-12-10",
    start_time: "11:30:00",
    end_time: "12:30:00",
    total_amount: "500.00",
    status: "pending",
    user: { name: "Mia Santos", email: "mia@example.test" },
    court: { id: 2, name: "Court 01" },
  },
  {
    id: 1048,
    booking_date: "2026-12-11",
    start_time: "09:00:00",
    end_time: "10:30:00",
    total_amount: "750.00",
    status: "confirmed",
    user: { name: "James Cruz", email: "james@example.test" },
    court: { id: 1, name: "Court 02" },
  },
  {
    id: 1049,
    booking_date: "2026-12-12",
    start_time: "13:00:00",
    end_time: "14:00:00",
    total_amount: "400.00",
    status: "cancelled",
    user: null,
    court: null,
  },
];

const noFilters = {
  search: "",
  status: "all" as const,
  courtId: "",
  fromDate: "",
  toDate: "",
};

describe("admin booking page filters", () => {
  it.each([
    ["booking ID", "1047"],
    ["booking reference", "BK-1048"],
    ["customer name", "mia santos"],
    ["customer email", "JAMES@EXAMPLE.TEST"],
    ["court name", "court 01"],
  ])("searches the loaded page by %s", (_field, search) => {
    const result = filterAdminBookings(bookings, { ...noFilters, search });
    expect(result).toHaveLength(1);
  });

  it("combines status, court, and inclusive date range filters", () => {
    const result = filterAdminBookings(bookings, {
      ...noFilters,
      status: "confirmed",
      courtId: "1",
      fromDate: "2026-12-11",
      toDate: "2026-12-11",
    });

    expect(result.map((booking) => booking.id)).toEqual([1048]);
  });

  it("returns the loaded page unchanged when no filters are active", () => {
    expect(filterAdminBookings(bookings, noFilters)).toEqual(bookings);
  });

  it("handles missing customer and court relationships safely", () => {
    expect(filterAdminBookings(bookings, { ...noFilters, search: "1049" })).toEqual([bookings[2]]);
    expect(filterAdminBookings(bookings, { ...noFilters, search: "unknown" })).toEqual([]);
  });
});
