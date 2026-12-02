let authToken: string | null = null;

export function setAuthToken(token: string): void {
  authToken = token;

  if (typeof window !== "undefined") {
    window.sessionStorage.setItem("authToken", token);
  }
}

export function getAuthToken(): string | null {
  if (authToken !== null) {
    return authToken;
  }

  if (typeof window === "undefined") {
    return null;
  }

  authToken = window.sessionStorage.getItem("authToken");

  return authToken;
}

export function clearAuthToken(): void {
  authToken = null;

  if (typeof window !== "undefined") {
    window.sessionStorage.removeItem("authToken");
  }
}
