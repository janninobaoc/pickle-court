import { getAuthToken } from "./auth-token";
import { getApiBaseUrl } from "./api-config";

export type AdminBookingStatus = "pending" | "confirmed" | "cancelled";

export type AdminBookingsQuery = {
  search?: string;
  status?: AdminBookingStatus | "all";
  courtId?: string | number;
  fromDate?: string;
  toDate?: string;
};

export type AdminBooking = {
  id: number;
  reference: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  total_amount: string;
  status: AdminBookingStatus;
  created_at: string | null;
  updated_at: string | null;
  user: { id: number; name: string; email: string | null } | null;
  court: {
    id: number;
    name: string;
    type: string;
    description: string | null;
    hourly_rate: string | number;
    status: string;
    location: string | null;
    amenities: string[] | null;
    opening_time: string | null;
    closing_time: string | null;
    operating_days: string[] | null;
  } | null;
};

export type AdminBookingsResult = {
  bookings: AdminBooking[];
  total: number;
  currentPage: number;
  lastPage: number;
  perPage: number;
  from: number | null;
  to: number | null;
};

export class AdminBookingsApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "AdminBookingsApiError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseNullableString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function parseNullableStringArray(value: unknown): string[] | null {
  if (value === null || value === undefined) return null;
  if (!Array.isArray(value)) return null;

  const parsed: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") return null;
    parsed.push(item);
  }
  return parsed;
}

function parseRelatedUser(value: unknown): AdminBooking["user"] {
  if (
    !isRecord(value) || typeof value.id !== "number" || !Number.isSafeInteger(value.id) || value.id <= 0 ||
    typeof value.name !== "string"
  ) return null;
  return {
    id: value.id,
    name: value.name,
    email: parseNullableString(value.email),
  };
}

function parseRelatedCourt(value: unknown): AdminBooking["court"] {
  if (
    !isRecord(value) || typeof value.id !== "number" || !Number.isSafeInteger(value.id) || value.id <= 0 || typeof value.name !== "string" ||
    typeof value.type !== "string" || typeof value.status !== "string" ||
    (typeof value.hourly_rate !== "string" && typeof value.hourly_rate !== "number")
  ) return null;

  return {
    id: value.id,
    name: value.name,
    type: value.type,
    description: parseNullableString(value.description),
    hourly_rate: value.hourly_rate,
    status: value.status,
    location: parseNullableString(value.location),
    amenities: parseNullableStringArray(value.amenities),
    opening_time: parseNullableString(value.opening_time),
    closing_time: parseNullableString(value.closing_time),
    operating_days: parseNullableStringArray(value.operating_days),
  };
}

function parseAdminBooking(value: unknown): AdminBooking {
  if (!isRecord(value)) {
    throw new AdminBookingsApiError("The booking list response was invalid.", 500);
  }

  const validStatus = value.status === "pending" || value.status === "confirmed" || value.status === "cancelled";
  const validDate = typeof value.booking_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.booking_date);
  const validTime = (time: unknown) => typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time);
  const validAmount = typeof value.total_amount === "string" && /^\d+(?:\.\d{1,2})?$/.test(value.total_amount);

  if (
    typeof value.id !== "number" || !Number.isSafeInteger(value.id) || value.id <= 0 ||
    !validDate || !validTime(value.start_time) || !validTime(value.end_time) ||
    !validAmount || !validStatus ||
    (value.created_at !== null && typeof value.created_at !== "string") ||
    (value.updated_at !== null && typeof value.updated_at !== "string")
  ) {
    throw new AdminBookingsApiError("The booking list response was invalid.", 500);
  }

  return {
    id: value.id,
    reference: `BK-${value.id}`,
    booking_date: value.booking_date as string,
    start_time: value.start_time as string,
    end_time: value.end_time as string,
    total_amount: value.total_amount as string,
    status: value.status as AdminBookingStatus,
    created_at: value.created_at,
    updated_at: value.updated_at,
    user: parseRelatedUser(value.user),
    court: parseRelatedCourt(value.court),
  };
}

function getFailureMessage(status: number) {
  if (status === 401) return "Your authentication could not be verified. Please sign in again.";
  if (status === 403) return "You do not have permission to view bookings.";
  return "Unable to load recent bookings. Please try again.";
}

export async function getAdminBookings(
  perPage = 5,
  pageNumber = 1,
  filters: AdminBookingsQuery = {},
): Promise<AdminBookingsResult> {
  if (!Number.isSafeInteger(perPage) || perPage < 1 || perPage > 100 || !Number.isSafeInteger(pageNumber) || pageNumber < 1) {
    throw new AdminBookingsApiError("The requested booking page size is invalid.", 422);
  }

  const query = new URLSearchParams({
    per_page: String(perPage),
    page: String(pageNumber),
  });
  const search = filters.search?.trim();

  if (search) query.set("search", search);
  if (filters.status && filters.status !== "all") query.set("status", filters.status);
  if (filters.courtId !== undefined && String(filters.courtId).trim()) {
    query.set("court_id", String(filters.courtId).trim());
  }
  if (filters.fromDate) query.set("from_date", filters.fromDate);
  if (filters.toDate) query.set("to_date", filters.toDate);

  const headers = new Headers({ Accept: "application/json" });
  const token = getAuthToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  try {
    const response = await fetch(
      `${getApiBaseUrl()}/admin/bookings?${query.toString()}`,
      { method: "GET", cache: "no-store", credentials: "omit", headers },
    );
    const body: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      throw new AdminBookingsApiError(getFailureMessage(response.status), response.status);
    }

    if (!isRecord(body) || body.status !== 200 || !isRecord(body.data)) {
      throw new AdminBookingsApiError("The booking list response was invalid.", 500);
    }

    const page = body.data;
    const isPositiveInteger = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value > 0;
    const isCount = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
    const isNullableCount = (value: unknown) => value === null || isCount(value);

    if (
      !isCount(page.total) || !isPositiveInteger(page.current_page) ||
      !isPositiveInteger(page.last_page) || !isPositiveInteger(page.per_page) ||
      !isNullableCount(page.from) || !isNullableCount(page.to) || !Array.isArray(page.data)
    ) {
      throw new AdminBookingsApiError("The booking list response was invalid.", 500);
    }

    return {
      bookings: page.data.map(parseAdminBooking),
      total: page.total as number,
      currentPage: page.current_page as number,
      lastPage: page.last_page as number,
      perPage: page.per_page as number,
      from: page.from as number | null,
      to: page.to as number | null,
    };
  } catch (error) {
    if (error instanceof AdminBookingsApiError) throw error;
    throw new AdminBookingsApiError("Unable to connect to the server. Please try again.", 0);
  }
}
