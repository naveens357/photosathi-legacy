/**
 * Browser-side client for the PhotoSathi API.
 *
 * Adds the JWT access token to each request and, when it has expired,
 * swaps the refresh token for a new one and retries once. Tokens are kept
 * in localStorage for the prototype (D-021).
 */

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const ACCESS_KEY = "photosathi.access";
const REFRESH_KEY = "photosathi.refresh";

/** Read/write the saved tokens. Storage can be blocked, so every call is guarded. */
export const tokenStore = {
  get access(): string | null {
    try {
      return localStorage.getItem(ACCESS_KEY);
    } catch {
      return null;
    }
  },
  get refresh(): string | null {
    try {
      return localStorage.getItem(REFRESH_KEY);
    } catch {
      return null;
    }
  },
  save(access: string, refresh?: string): void {
    try {
      localStorage.setItem(ACCESS_KEY, access);
      if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
    } catch {
      /* Storage blocked: the user stays signed in only for this page view. */
    }
  },
  clear(): void {
    try {
      localStorage.removeItem(ACCESS_KEY);
      localStorage.removeItem(REFRESH_KEY);
    } catch {
      /* Nothing to clear. */
    }
  },
};

/** An error response from the API, with the parsed JSON body. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public data: unknown,
  ) {
    super(errorText(data) || `Request failed (${status})`);
  }
}

/**
 * Turn a DRF error body into one readable sentence.
 *
 * DRF returns `{"field": ["msg"]}`, `{"detail": "msg"}` or `["msg"]`.
 */
export function errorText(data: unknown): string {
  if (!data) return "";
  if (typeof data === "string") return data;
  if (Array.isArray(data)) return data.map(errorText).join(" ");
  if (typeof data === "object") {
    return Object.entries(data as Record<string, unknown>)
      .map(([field, value]) => {
        const text = errorText(value);
        return field === "detail" || field === "non_field_errors" ? text : `${field}: ${text}`;
      })
      .join(" ");
  }
  return String(data);
}

/**
 * Split a DRF error into per-field messages, so each error can be shown
 * next to its field (playbook §8). Anything not tied to a field goes
 * under `form`.
 */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) {
    return { form: "We couldn't reach PhotoSathi. Check your connection and try again." };
  }
  const data = error.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { form: errorText(data) || error.message };
  }
  const result: Record<string, string> = {};
  for (const [field, value] of Object.entries(data as Record<string, unknown>)) {
    const key = field === "detail" || field === "non_field_errors" ? "form" : field;
    result[key] = errorText(value);
  }
  return result;
}

/** Turn a stored-file path like `/media/x.webp` into a full URL. */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return path.startsWith("http") ? path : `${API_URL}${path}`;
}

/** Ask for a new access token. Returns false if the refresh token is dead. */
async function refreshAccessToken(): Promise<boolean> {
  const refresh = tokenStore.refresh;
  if (!refresh) return false;
  const response = await fetch(`${API_URL}/api/v1/auth/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  });
  if (!response.ok) {
    tokenStore.clear();
    return false;
  }
  const data = (await response.json()) as { access: string };
  tokenStore.save(data.access);
  return true;
}

interface RequestOptions {
  method?: string;
  /** A plain object is sent as JSON; FormData is sent as multipart (uploads). */
  body?: unknown;
}

/**
 * Call the API and return the parsed JSON.
 *
 * @param path - path under the API host, e.g. `/api/v1/bookings/`.
 * @throws ApiError on any non-2xx response.
 */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const send = async (): Promise<Response> => {
    const headers: Record<string, string> = {};
    const access = tokenStore.access;
    if (access) headers.Authorization = `Bearer ${access}`;
    let body: BodyInit | undefined;
    if (options.body instanceof FormData) {
      body = options.body; // The browser sets the multipart boundary itself.
    } else if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(options.body);
    }
    return fetch(`${API_URL}${path}`, { method: options.method ?? "GET", headers, body });
  };

  let response = await send();
  if (response.status === 401 && tokenStore.refresh && (await refreshAccessToken())) {
    response = await send();
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, data);
  return data as T;
}

/** Make sure the access token is fresh (used before opening a WebSocket). */
export async function ensureFreshToken(): Promise<string | null> {
  try {
    await api("/api/v1/auth/me/");
  } catch {
    return null;
  }
  return tokenStore.access;
}

/**
 * Download a file from the API with the user's token (a plain link can't
 * send the Authorization header), e.g. the payment ledger CSV.
 */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const response = await fetch(`${API_URL}${path}`, {
    headers: tokenStore.access ? { Authorization: `Bearer ${tokenStore.access}` } : {},
  });
  if (!response.ok) throw new ApiError(response.status, null);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
