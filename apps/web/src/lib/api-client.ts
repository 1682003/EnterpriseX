const API_BASE =
  (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4401/api/v1")
    .replace(/\/$/, "");

const ACCESS_TOKEN_KEY = "enterprisex_access_token";
const REFRESH_TOKEN_KEY = "enterprisex_refresh_token";

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  requestId?: string;
  message?: string;
}

export class ApiError extends Error {
  status: number;
  details: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export const authStorage = {
  getAccessToken(): string | null {
    if (typeof window === "undefined") return null;
    return sessionStorage.getItem(ACCESS_TOKEN_KEY);
  },

  getRefreshToken(): string | null {
    if (typeof window === "undefined") return null;
    return sessionStorage.getItem(REFRESH_TOKEN_KEY);
  },

  save(accessToken: string, refreshToken: string): void {
    if (typeof window === "undefined") return;

    sessionStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    sessionStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },

  clear(): void {
    if (typeof window === "undefined") return;

    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  },

  isAuthenticated(): boolean {
    return Boolean(this.getAccessToken());
  },
};

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  authenticated?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const {
    body,
    authenticated = true,
    headers: customHeaders,
    ...requestOptions
  } = options;

  const headers = new Headers(customHeaders);

  if (!(body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  headers.set("Accept", "application/json");

  if (authenticated) {
    const token = authStorage.getAccessToken();

    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  let response: Response;

  try {
    response = await fetch(`${API_BASE}${path.startsWith("/") ? path : `/${path}`}`, {
      ...requestOptions,
      headers,
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
            ? body
            : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      "Unable to connect to EnterpriseX API. Check whether the API container is running.",
      0
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") || "";

  let result: unknown;

  if (contentType.includes("application/json")) {
    result = await response.json();
  } else {
    result = await response.text();
  }

  if (!response.ok) {
    if (response.status === 401 && authenticated) {
      authStorage.clear();
    }

    const message =
      typeof result === "object" && result !== null
        ? (result as { message?: string; error?: string }).message || (result as { message?: string; error?: string }).error || "API request failed"
        : typeof result === "string" && result
          ? result
          : "API request failed";

    throw new ApiError(message, response.status, result);
  }

  return result as T;
}

export const api = {
  get<T>(path: string, options?: RequestOptions) {
    return apiRequest<T>(path, {
      ...options,
      method: "GET",
    });
  },

  post<T>(path: string, body?: unknown, options?: RequestOptions) {
    return apiRequest<T>(path, {
      ...options,
      method: "POST",
      body,
    });
  },

  patch<T>(path: string, body?: unknown, options?: RequestOptions) {
    return apiRequest<T>(path, {
      ...options,
      method: "PATCH",
      body,
    });
  },

  put<T>(path: string, body?: unknown, options?: RequestOptions) {
    return apiRequest<T>(path, {
      ...options,
      method: "PUT",
      body,
    });
  },

  delete<T>(path: string, options?: RequestOptions) {
    return apiRequest<T>(path, {
      ...options,
      method: "DELETE",
    });
  },
};

export interface LoginResult {
  success: boolean;
  data: {
    accessToken: string;
    refreshToken: string;
    user?: {
      id: string;
      email: string;
      name?: string;
      role: string;
      organizationId: string;
    };
  };
}

export async function login(email: string, password: string) {
  const result = await api.post<LoginResult>(
    "/auth/login",
    { email, password },
    { authenticated: false }
  );

  if (!result.data?.accessToken || !result.data?.refreshToken) {
    throw new ApiError("Login response did not contain valid tokens.", 500);
  }

  authStorage.save(
    result.data.accessToken,
    result.data.refreshToken
  );

  return result.data;
}

export async function logout() {
  try {
    if (authStorage.getAccessToken()) {
      await api.post("/auth/logout");
    }
  } finally {
    authStorage.clear();
  }
}

export async function getCurrentUser<T>() {
  return api.get<T>("/auth/me");
}

export { API_BASE };

