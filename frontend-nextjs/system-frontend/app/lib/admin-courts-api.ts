import type {
    ApiCourt,
    CreateAdminCourtPayload,
    CreateAdminCourtResponse,
    UpdateAdminCourtPayload,
    UpdateAdminCourtResponse,
} from "../types/court";
import { type ValidationErrors } from "./auth-api";
import { getAuthToken } from "./auth-token";
import { getApiBaseUrl } from "./api-config";

export class AdminCourtsApiError extends Error {
    constructor(
        message: string,
        public readonly status: number,
        public readonly errors: ValidationErrors = {},
    ) {
        super(message);
        this.name = "AdminCourtsApiError";
    }
}

export interface DeleteAdminCourtResponse {
    message: string;
}

export type AdminCourtAvailability = "available" | "unavailable";

export type AdminCourtsQuery = {
    page?: number;
    perPage?: number;
    search?: string;
    type?: "Indoor" | "Outdoor" | "All";
    availability?: AdminCourtAvailability | "All";
};

export type AdminCourtsResult = {
    courts: ApiCourt[];
    currentPage: number;
    perPage: number;
    total: number;
    lastPage: number;
    from: number | null;
    to: number | null;
};

function apiEndpoint(path: string): string {
    return `${getApiBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

function authenticatedRequestHeaders(headers?: HeadersInit): Headers {
    const requestHeaders = new Headers(headers);
    requestHeaders.set("Accept", "application/json");

    const token = getAuthToken();
    if (token) {
        requestHeaders.set("Authorization", `Bearer ${token}`);
    } else {
        requestHeaders.delete("Authorization");
    }

    return requestHeaders;
}

function authenticatedFetch(path: string, init: RequestInit): Promise<Response> {
    return fetch(apiEndpoint(path), {
        ...init,
        credentials: "omit",
        headers: authenticatedRequestHeaders(init.headers),
    });
}

function isValidationErrors(value: unknown): value is ValidationErrors {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
        return false;
    }

    return Object.values(value as Record<string, unknown>).every(
        (fieldErrors) =>
            Array.isArray(fieldErrors) &&
            fieldErrors.every((message) => typeof message === "string"),
    );
}

function isApiCourt(value: unknown): value is ApiCourt {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
        return false;
    }

    const court = value as Record<string, unknown>;
    const isNullableString = (field: unknown) => field === null || typeof field === "string";
    const isStringArrayOrNull = (field: unknown) =>
        field === null ||
        (Array.isArray(field) && field.every((item) => typeof item === "string"));

    return (
        typeof court.id === "number" &&
        typeof court.name === "string" &&
        typeof court.type === "string" &&
        isNullableString(court.description) &&
        (typeof court.hourly_rate === "string" || typeof court.hourly_rate === "number") &&
        typeof court.status === "string" &&
        isNullableString(court.location) &&
        isStringArrayOrNull(court.amenities) &&
        isNullableString(court.opening_time) &&
        isNullableString(court.closing_time) &&
        isStringArrayOrNull(court.operating_days) &&
        isNullableString(court.image) &&
        isNullableString(court.created_at) &&
        isNullableString(court.updated_at)
    );
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
    return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isNullableCount(value: unknown): value is number | null {
    return value === null || (typeof value === "number" && Number.isSafeInteger(value) && value >= 0);
}

function parseAdminCourtsResponse(body: unknown): AdminCourtsResult {
    if (!isRecord(body) || body.status !== 200 || !isRecord(body.data)) {
        throw new Error("Invalid admin courts response: expected a paginated courts object.");
    }

    const page = body.data;
    if (
        !isPositiveInteger(page.current_page) ||
        !isPositiveInteger(page.per_page) ||
        !isPositiveInteger(page.last_page) ||
        typeof page.total !== "number" || !Number.isSafeInteger(page.total) || page.total < 0 ||
        !isNullableCount(page.from) ||
        !isNullableCount(page.to) ||
        !Array.isArray(page.data) ||
        !page.data.every(isApiCourt)
    ) {
        throw new Error("Invalid admin courts response: pagination metadata or court records are malformed.");
    }

    return {
        courts: page.data,
        currentPage: page.current_page,
        perPage: page.per_page,
        total: page.total,
        lastPage: page.last_page,
        from: page.from,
        to: page.to,
    };
}

async function getResponseError(
    response: Response,
    fallbackMessage: string,
): Promise<AdminCourtsApiError> {
    const body: unknown = await response.json().catch(() => null);
    const responseBody =
        body !== null && typeof body === "object" && !Array.isArray(body)
            ? (body as { message?: unknown; errors?: unknown })
            : null;
    const responseMessage = responseBody?.message;
    const message =
        typeof responseMessage === "string" && responseMessage.trim().length > 0
            ? responseMessage
            : fallbackMessage;
    const errors =
        response.status === 422 && isValidationErrors(responseBody?.errors)
            ? responseBody.errors
            : {};

    return new AdminCourtsApiError(message, response.status, errors);
}

async function getAdminCourtsPage(query: AdminCourtsQuery = {}): Promise<AdminCourtsResult> {
    const page = query.page ?? 1;
    const perPage = query.perPage ?? 15;
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(perPage) || perPage < 1 || perPage > 100) {
        throw new AdminCourtsApiError("The requested court page is invalid.", 422);
    }

    const params = new URLSearchParams({ page: String(page), per_page: String(perPage) });
    const search = query.search?.trim();
    if (search) params.set("search", search);
    if (query.type && query.type !== "All") params.set("type", query.type);
    if (query.availability && query.availability !== "All") params.set("availability", query.availability);

    const response = await authenticatedFetch(`/admin/courts?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
    });

    if (!response.ok) {
        throw new AdminCourtsApiError(
            `Failed to fetch admin courts (${response.status})`,
            response.status
        );
    }

    const body: unknown = await response.json().catch(() => null);

    try {
        return parseAdminCourtsResponse(body);
    } catch (error) {
        throw new AdminCourtsApiError(
            error instanceof Error ? error.message : "Invalid admin courts response.",
            response.status,
        );
    }
}

export function getAdminCourts(): Promise<ApiCourt[]>;
export function getAdminCourts(query: AdminCourtsQuery): Promise<AdminCourtsResult>;
export async function getAdminCourts(
    query?: AdminCourtsQuery,
): Promise<ApiCourt[] | AdminCourtsResult> {
    if (query) return getAdminCourtsPage(query);

    // Preserve the original helper's full-list behavior for the dashboard and booking filters.
    const firstPage = await getAdminCourtsPage({ page: 1, perPage: 100 });
    const pages = [firstPage];
    for (let page = 2; page <= firstPage.lastPage; page += 1) {
        pages.push(await getAdminCourtsPage({ page, perPage: firstPage.perPage }));
    }

    return pages.flatMap((result) => result.courts);
}

export async function getAdminCourt(id: string | number): Promise<ApiCourt> {
    const response = await authenticatedFetch(
        `/admin/courts/${encodeURIComponent(String(id))}`,
        { method: "GET", cache: "no-store" },
    );

    if (!response.ok) {
        throw new AdminCourtsApiError(
            `Failed to fetch admin court (${response.status})`,
            response.status,
        );
    }

    const data: unknown = await response.json().catch(() => null);
    if (!isApiCourt(data)) {
        throw new AdminCourtsApiError(
            "Invalid admin court response: expected a court object.",
            response.status,
        );
    }

    return data;
}

export async function createAdminCourt(
    payload: CreateAdminCourtPayload,
): Promise<CreateAdminCourtResponse> {
    const response = await authenticatedFetch("/admin/courts", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
    });

    if (!response.ok) {
        throw await getResponseError(
            response,
            `Failed to create admin court (${response.status})`,
        );
    }

    let data: unknown;

    try {
        data = await response.json();
    } catch {
        throw new AdminCourtsApiError(
            `Invalid court creation response (${response.status})`,
            response.status,
        );
    }

    if (data === null || typeof data !== "object" || Array.isArray(data)) {
        throw new AdminCourtsApiError(
            `Invalid court creation response (${response.status})`,
            response.status,
        );
    }

    const responseBody = data as Record<string, unknown>;

    if (
        typeof responseBody.status !== "number" ||
        typeof responseBody.message !== "string"
    ) {
        throw new AdminCourtsApiError(
            `Invalid court creation response (${response.status})`,
            response.status,
        );
    }

    return {
        status: responseBody.status,
        message: responseBody.message,
    };
}

export async function updateAdminCourt(
    id: string | number,
    payload: UpdateAdminCourtPayload,
): Promise<UpdateAdminCourtResponse> {
    const response = await authenticatedFetch(`/admin/courts/${encodeURIComponent(String(id))}`, {
        method: "PUT",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
    });

    if (!response.ok) {
        throw await getResponseError(
            response,
            `Failed to update admin court (${response.status})`,
        );
    }

    let data: unknown;

    try {
        data = await response.json();
    } catch {
        throw new AdminCourtsApiError(
            `Invalid court update response (${response.status})`,
            response.status,
        );
    }

    if (data === null || typeof data !== "object" || Array.isArray(data)) {
        throw new AdminCourtsApiError(
            `Invalid court update response (${response.status})`,
            response.status,
        );
    }

    const responseBody = data as Record<string, unknown>;

    if (
        typeof responseBody.status !== "number" ||
        typeof responseBody.message !== "string" ||
        !isApiCourt(responseBody.data)
    ) {
        throw new AdminCourtsApiError(
            `Invalid court update response (${response.status})`,
            response.status,
        );
    }

    return {
        status: responseBody.status,
        message: responseBody.message,
        data: responseBody.data,
    };
}

export async function deleteAdminCourt(
    id: string | number,
): Promise<DeleteAdminCourtResponse> {
    const response = await authenticatedFetch(
        `/admin/courts/${encodeURIComponent(String(id))}`,
        { method: "DELETE" },
    );

    if (!response.ok) {
        throw await getResponseError(
            response,
            `Failed to delete admin court (${response.status})`,
        );
    }

    const body: unknown = await response.json().catch(() => null);
    if (
        body === null ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        typeof (body as { message?: unknown }).message !== "string"
    ) {
        throw new AdminCourtsApiError(
            `Invalid court deletion response (${response.status})`,
            response.status,
        );
    }

    return { message: (body as { message: string }).message };
}
