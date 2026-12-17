import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AdminDashboardApiError,
  getAdminDashboardSummary,
} from "../app/lib/admin-dashboard-api";
import { clearAuthToken, setAuthToken } from "../app/lib/auth-token";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function dashboardResponse(overrides: Record<string, unknown> = {}) {
  return {
    status: 200,
    data: {
      total_bookings: 28,
      pending_bookings: 6,
      confirmed_bookings: 18,
      cancelled_bookings: 4,
      today_bookings: 3,
      total_courts: 12,
      available_courts: 8,
      recent_bookings: [
        {
          id: 1047,
          booking_date: "2026-12-10",
          start_time: "11:30:00",
          status: "pending",
          user: { name: "Mia Santos" },
          court: { name: "Court 01" },
        },
      ],
      ...overrides,
    },
  };
}

describe("admin dashboard API helper", () => {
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

  it("requests the protected summary endpoint and parses all dashboard fields", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(dashboardResponse()));

    await expect(getAdminDashboardSummary()).resolves.toEqual({
      total_bookings: 28,
      pending_bookings: 6,
      confirmed_bookings: 18,
      cancelled_bookings: 4,
      today_bookings: 3,
      total_courts: 12,
      available_courts: 8,
      recent_bookings: [{
        id: 1047,
        booking_date: "2026-12-10",
        start_time: "11:30:00",
        status: "pending",
        user: { name: "Mia Santos" },
        court: { name: "Court 01" },
      }],
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:8000/api/admin/dashboard/summary");
    const request = fetchMock.mock.calls[0][1] as RequestInit;
    const headers = new Headers(request.headers);
    expect(request.method).toBe("GET");
    expect(request.credentials).toBe("omit");
    expect(request.cache).toBe("no-store");
    expect(headers.get("Accept")).toBe("application/json");
    expect(headers.get("Authorization")).toBe("Bearer admin-test-bearer-token");
  });

  it("accepts zero counts and nullable booking relationships", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(dashboardResponse({
      total_bookings: 0,
      pending_bookings: 0,
      confirmed_bookings: 0,
      cancelled_bookings: 0,
      today_bookings: 0,
      total_courts: 0,
      available_courts: 0,
      recent_bookings: [{
        id: 1,
        booking_date: "2026-12-10",
        start_time: "09:00",
        status: "cancelled",
        user: null,
        court: null,
      }],
    })));

    await expect(getAdminDashboardSummary()).resolves.toMatchObject({
      total_bookings: 0,
      pending_bookings: 0,
      confirmed_bookings: 0,
      cancelled_bookings: 0,
      today_bookings: 0,
      total_courts: 0,
      available_courts: 0,
      recent_bookings: [{ user: null, court: null }],
    });
  });

  it("rejects malformed summary and recent booking fields", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ status: 200, data: [] }))
      .mockResolvedValueOnce(jsonResponse(dashboardResponse({ total_bookings: -1 })))
      .mockResolvedValueOnce(jsonResponse(dashboardResponse({ confirmed_bookings: -1 })))
      .mockResolvedValueOnce(jsonResponse(dashboardResponse({ cancelled_bookings: 1.5 })))
      .mockResolvedValueOnce(jsonResponse(dashboardResponse({ confirmed_bookings: undefined })))
      .mockResolvedValueOnce(jsonResponse(dashboardResponse({
        recent_bookings: [{
          id: 1,
          booking_date: "2026-12-10",
          start_time: "09:00",
          status: "completed",
          user: null,
          court: null,
        }],
      })))
      .mockResolvedValueOnce(jsonResponse(dashboardResponse({ recent_bookings: Array(6).fill({}) })));

    for (let attempt = 0; attempt < 7; attempt += 1) {
      await expect(getAdminDashboardSummary()).rejects.toBeInstanceOf(AdminDashboardApiError);
    }
  });

  it("reports authentication, authorization, and server errors", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({}, 401))
      .mockResolvedValueOnce(jsonResponse({}, 403))
      .mockResolvedValueOnce(jsonResponse({}, 500));

    await expect(getAdminDashboardSummary()).rejects.toMatchObject({
      status: 401,
      message: "Your authentication could not be verified. Please sign in again.",
    });
    await expect(getAdminDashboardSummary()).rejects.toMatchObject({
      status: 403,
      message: "You do not have permission to view the dashboard summary.",
    });
    await expect(getAdminDashboardSummary()).rejects.toMatchObject({
      status: 500,
      message: "Unable to load the dashboard summary. Please try again.",
    });
  });

  it("normalizes network failures into a dashboard API error", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Network unavailable"));

    await expect(getAdminDashboardSummary()).rejects.toMatchObject({
      name: "AdminDashboardApiError",
      status: 0,
      message: "Unable to connect to the server. Please try again.",
    });
  });
});
