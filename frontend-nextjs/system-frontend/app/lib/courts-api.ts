import { ApiCourt } from "../types/court";
import { getApiBaseUrl } from "./api-config";

export async function getCourts(): Promise<ApiCourt[]> {
    const response = await fetch(`${getApiBaseUrl()}/courts`, {
        method: "GET",
        credentials: "omit",
        headers: {
            Accept: "application/json",
        },
        cache: "no-store",
    });

    if (!response.ok) {
        throw new Error(`Failed to fetch courts (${response.status})`);
    }

    const data: unknown = await response.json();

    if (!Array.isArray(data)) {
        throw new Error("Invalid courts response: expected an array.");
    }

    return data as ApiCourt[];
}

export async function getCourtById(id: string): Promise<ApiCourt | null> {
    const response = await fetch(`${getApiBaseUrl()}/courts/${id}`, {
        method: "GET",
        credentials: "omit",
        headers: {
            Accept: "application/json",
        },
        cache: "no-store",
    });

    if (!response.ok) {
        if (response.status === 404) {
            return null;
        }

        throw new Error(`Failed to fetch court by ID (${response.status})`);
    }

    const data: unknown = await response.json();

    if (typeof data !== "object" || data === null) {
        throw new Error("Invalid court response: expected an object.");
    }

    return data as ApiCourt;
}

