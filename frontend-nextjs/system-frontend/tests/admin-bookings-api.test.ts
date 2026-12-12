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
          user: { id: 3, name: "Mia Santos", email: "mia@example.test" },
          court: { id: 2, name: "Court 01" },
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
        user: { name: "Mia Santos", email: "mia@example.test" },
        court: { id: 2, name: "Court 01" },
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

  it("keeps missing customer and court relationships nullable", async () => {
    const response = paginatedResponse({
      data: [{
        id: 1048,
        booking_date: "2026-12-11",
        start_time: "09:00",
        end_time: "10:00",
        total_amount: "400",
        status: "confirmed",
        user: null,
        court: null,
      }],
    });
    fetchMock.mockResolvedValueOnce(jsonResponse(response));

    const result = await getAdminBookings();
    expect(result.bookings[0]).toMatchObject({ user: null, court: null });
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
});
