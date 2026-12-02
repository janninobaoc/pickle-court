export function getApiBaseUrl(): string {
    const configuredBaseUrl =
        process.env.NEXT_PUBLIC_API_BASE_URL ||
        process.env.NEXT_PUBLIC_API_URL ||
        "http://localhost:8000";

    const normalizedBaseUrl = configuredBaseUrl.replace(/\/+$/, "");

    return `${normalizedBaseUrl.replace(/(?:\/api)+$/i, "")}/api`;
}