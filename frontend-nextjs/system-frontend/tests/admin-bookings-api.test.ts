import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminBookingsApiError, getAdminBookings } from "../app/lib/admin-bookings-api";
import { clearAuthToken, setAuthToken } from "../app/lib/auth-token";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function paginatedResponse(overrides: Record<string, unknown> = {}) {
  return {
    status: 200,
    data: {
      current_page: 2,
      last_page: 3,
      per_page: 6,
      from: 7,
      to: 12,
      total: 16,
      data: [
        {
          id: 1047,
          booking_date: "2026-12-10",
          start_time: "11:30:00",
          end_time: "12:30:00",
          total_amount: "500.00",
          status: "pending",
          created_at: "2026-12-10T03:30:00.000000Z",
          updated_at: "2026-12-10T04:00:00.000000Z",
          user: { id: 3, name: "Mia Santos", email: "mia@example.test" },
          court: {
            id: 2,
            name: "Court 01",
            type: "Indoor",
            description: "Air-conditioned court",
            hourly_rate: "450.00",
            status: "available",
            location: "Cebu City",
            amenities: ["Lighting", "Restrooms"],
            opening_time: "08:00:00",
            closing_time: "22:00:00",
            operating_days: ["Monday", "Tuesday"],
          },
        },
      ],
      ...overrides,
    },
  };
}

describe("admin bookings API helper", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "http://localhost:8000/api/api/");
    vi.stubGlobal("fetch", fetchMock);
    setAuthToken("admin-test-bearer-token");
  });

  afterEach(() => {
    clearAuthToken();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("parses nested booking data and pagination metadata", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(paginatedResponse()));

    await expect(getAdminBookings(6, 2)).resolves.toEqual({
      bookings: [{
        id: 1047,
        booking_date: "2026-12-10",
        start_time: "11:30:00",
        end_time: "12:30:00",
        total_amount: "500.00",
        status: "pending",
        reference: "BK-1047",
        created_at: "2026-12-10T03:30:00.000000Z",
        updated_at: "2026-12-10T04:00:00.000000Z",
        user: { id: 3, name: "Mia Santos", email: "mia@example.test" },
        court: {
          id: 2,
          name: "Court 01",
          type: "Indoor",
          description: "Air-conditioned court",
          hourly_rate: "450.00",
          status: "available",
          location: "Cebu City",
          amenities: ["Lighting", "Restrooms"],
          opening_time: "08:00:00",
          closing_time: "22:00:00",
          operating_days: ["Monday", "Tuesday"],
        },
      }],
      total: 16,
      currentPage: 2,
      lastPage: 3,
      perPage: 6,
      from: 7,
      to: 12,
    });

    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:8000/api/admin/bookings?per_page=6&page=2");
    const request = fetchMock.mock.calls[0][1] as RequestInit;
    const headers = new Headers(request.headers);
    expect(request.credentials).toBe("omit");
    expect(request.cache).toBe("no-store");
    expect(headers.get("Authorization")).toBe("Bearer admin-test-bearer-token");
  });

  it("serializes trimmed search, filters, page, and page size", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(paginatedResponse()));

    await getAdminBookings(6, 3, {
      search: "  Mia Santos  ",
      status: "confirmed",
      courtId: "9",
      fromDate: "2026-12-01",
      toDate: "2026-12-31",
    });

    const requestUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(requestUrl.pathname).toBe("/api/admin/bookings");
    expect(Object.fromEntries(requestUrl.searchParams)).toEqual({
      per_page: "6",
      page: "3",
      search: "Mia Santos",
      status: "confirmed",
      court_id: "9",
      from_date: "2026-12-01",
      to_date: "2026-12-31",
    });
  });

  it("omits empty search and All filter values", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(paginatedResponse()));

    await getAdminBookings(6, 1, {
      search: "   ",
      status: "all",
      courtId: "",
      fromDate: "",
      toDate: "",
    });

    const requestUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(Object.fromEntries(requestUrl.searchParams)).toEqual({
      per_page: "6",
      page: "1",
    });
  });

  it.each([
    [{ fromDate: "2026-12-01" }, { from_date: "2026-12-01" }],
    [{ toDate: "2026-12-31" }, { to_date: "2026-12-31" }],
  ])("serializes an individual date boundary", async (filters, expected) => {
    fetchMock.mockResolvedValueOnce(jsonResponse(paginatedResponse()));

    await getAdminBookings(6, 2, filters);

    const requestUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(Object.fromEntries(requestUrl.searchParams)).toEqual({
      per_page: "6",
      page: "2",
      ...expected,
    });
  });

  it("keeps missing customer and court relationships nullable", async () => {
    const response = paginatedResponse({
      data: [{
        id: 1048,
        booking_date: "2026-12-11",
        start_time: "09:00",
        end_time: "10:00",
        total_amount: "400",
        status: "confirmed",
        created_at: null,
        updated_at: null,
        user: null,
        court: null,
      }],
    });
    fetchMock.mockResolvedValueOnce(jsonResponse(response));

    const result = await getAdminBookings();
    expect(result.bookings[0]).toMatchObject({ user: null, court: null });
  });

  it("normalizes missing customer email and nullable court details", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(paginatedResponse({
      data: [{
        ...paginatedResponse().data.data[0],
        user: { id: 3, name: "Mia Santos" },
        court: {
          id: 2,
          name: "Court 01",
          type: "Indoor",
          hourly_rate: "450.00",
          status: "unavailable",
          description: null,
          location: null,
          amenities: null,
          opening_time: null,
          closing_time: null,
          operating_days: null,
        },
      }],
    })));

    const result = await getAdminBookings();
    expect(result.bookings[0].user).toEqual({ id: 3, name: "Mia Santos", email: null });
    expect(result.bookings[0].court).toEqual({
      id: 2,
      name: "Court 01",
      type: "Indoor",
      description: null,
      hourly_rate: "450.00",
      status: "unavailable",
      location: null,
      amenities: null,
      opening_time: null,
      closing_time: null,
      operating_days: null,
    });
  });

  it("normalizes malformed optional court fields and rejects invalid booking timestamps", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(paginatedResponse({
      data: [{
        ...paginatedResponse().data.data[0],
        user: { id: "3", name: "Mia Santos", email: "mia@example.test" },
        court: {
          id: 2,
          name: "Court 01",
          type: "Indoor",
          hourly_rate: "450.00",
          status: "available",
          description: 42,
          amenities: ["Lighting", 42],
          operating_days: "Monday",
        },
      }],
    })));
    const result = await getAdminBookings();
    expect(result.bookings[0].user).toBeNull();
    expect(result.bookings[0].court).toMatchObject({
      description: null,
      location: null,
      amenities: null,
      opening_time: null,
      closing_time: null,
      operating_days: null,
    });

    fetchMock.mockResolvedValueOnce(jsonResponse(paginatedResponse({
      data: [{ ...paginatedResponse().data.data[0], created_at: 42 }],
    })));
    await expect(getAdminBookings()).rejects.toBeInstanceOf(AdminBookingsApiError);
  });

  it("rejects invalid pagination and booking fields", async () => {
    await expect(getAdminBookings(0)).rejects.toMatchObject({
      name: "AdminBookingsApiError",
      status: 422,
    });
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(jsonResponse(paginatedResponse({
      data: [{ ...paginatedResponse().data.data[0], status: "refunded" }],
    })));
    await expect(getAdminBookings()).rejects.toBeInstanceOf(AdminBookingsApiError);
  });

  it("reports API permission errors", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 403));
    await expect(getAdminBookings()).rejects.toMatchObject({
      status: 403,
      message: "You do not have permission to view bookings.",
    });
  });

  it("preserves the authentication error response", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 401));

    await expect(getAdminBookings()).rejects.toMatchObject({
      status: 401,
      message: "Your authentication could not be verified. Please sign in again.",
    });
  });
});
