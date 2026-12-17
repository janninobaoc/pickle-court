import type { AdminBookingStatus } from "./admin-bookings-api";
import { getApiBaseUrl } from "./api-config";
import { getAuthToken } from "./auth-token";

export type AdminDashboardRecentBooking = {
  id: number;
  booking_date: string;
  start_time: string;
  status: AdminBookingStatus;
  user: { name: string } | null;
  court: { name: string } | null;
};

export type AdminDashboardSummary = {
  total_bookings: number;
  pending_bookings: number;
  today_bookings: number;
  total_courts: number;
  available_courts: number;
  recent_bookings: AdminDashboardRecentBooking[];
};

export type AdminBookingsGlobalSummary = AdminDashboardSummary & {
  confirmed_bookings: number;
  cancelled_bookings: number;
};

export class AdminDashboardApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "AdminDashboardApiError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isRelatedName(value: unknown): value is { name: string } | null {
  return value === null || (isRecord(value) && typeof value.name === "string");
}

function parseRecentBooking(value: unknown): AdminDashboardRecentBooking {
  const validDate = isRecord(value) && typeof value.booking_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.booking_date);
  const validTime = isRecord(value) && typeof value.start_time === "string" && /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value.start_time);
  const validStatus = isRecord(value) && (
    value.status === "pending" || value.status === "confirmed" || value.status === "cancelled"
  );

  if (
    !isRecord(value) || !Number.isSafeInteger(value.id) || (value.id as number) <= 0 ||
    !validDate || !validTime || !validStatus ||
    !isRelatedName(value.user) || !isRelatedName(value.court)
  ) {
    throw new AdminDashboardApiError("The dashboard summary response was invalid.", 500);
  }

  return {
    id: value.id as number,
    booking_date: value.booking_date as string,
    start_time: value.start_time as string,
    status: value.status as AdminBookingStatus,
    user: value.user as AdminDashboardRecentBooking["user"],
    court: value.court as AdminDashboardRecentBooking["court"],
  };
}

function parseDashboardSummary(body: unknown): AdminBookingsGlobalSummary {
  if (!isRecord(body) || body.status !== 200 || !isRecord(body.data)) {
    throw new AdminDashboardApiError("The dashboard summary response was invalid.", 500);
  }

  const data = body.data;
  if (
    !isCount(data.total_bookings) || !isCount(data.pending_bookings) ||
    !isCount(data.confirmed_bookings) || !isCount(data.cancelled_bookings) ||
    !isCount(data.today_bookings) || !isCount(data.total_courts) ||
    !isCount(data.available_courts) || !Array.isArray(data.recent_bookings) ||
    data.recent_bookings.length > 5
  ) {
    throw new AdminDashboardApiError("The dashboard summary response was invalid.", 500);
  }

  return {
    total_bookings: data.total_bookings,
    pending_bookings: data.pending_bookings,
    confirmed_bookings: data.confirmed_bookings,
    cancelled_bookings: data.cancelled_bookings,
    today_bookings: data.today_bookings,
    total_courts: data.total_courts,
    available_courts: data.available_courts,
    recent_bookings: data.recent_bookings.map(parseRecentBooking),
  };
}

function getFailureMessage(status: number): string {
  if (status === 401) return "Your authentication could not be verified. Please sign in again.";
  if (status === 403) return "You do not have permission to view the dashboard summary.";
  return "Unable to load the dashboard summary. Please try again.";
}

export async function getAdminDashboardSummary(): Promise<AdminBookingsGlobalSummary> {
  const headers = new Headers({ Accept: "application/json" });
  const token = getAuthToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  try {
    const response = await fetch(`${getApiBaseUrl()}/admin/dashboard/summary`, {
      method: "GET",
      cache: "no-store",
      credentials: "omit",
      headers,
    });

    if (!response.ok) {
      throw new AdminDashboardApiError(getFailureMessage(response.status), response.status);
    }

    const body: unknown = await response.json().catch(() => null);
    return parseDashboardSummary(body);
  } catch (error) {
    if (error instanceof AdminDashboardApiError) throw error;
    throw new AdminDashboardApiError("Unable to connect to the server. Please try again.", 0);
  }
}
