/**
 * Browser-side client for the PhotoSathi API.
 *
 * Sign-in tokens live in httpOnly cookies set by the API, so no script on
 * the page can read them (D-029). Every request sends those cookies
 * (`credentials: "include"`), and every POST/PATCH/DELETE also sends the
 * `X-CSRFToken` header copied from the readable `csrftoken` cookie, which
 * proves the request came from our own pages. When the 30-minute access
 * cookie expires, the client refreshes it once and retries.
 */

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

/** The value of a readable cookie, e.g. `csrftoken`. */
function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

let csrfReady: Promise<void> | null = null;

/** Make sure the CSRF cookie exists (asks the API once per page load). */
export function ensureCsrf(): Promise<void> {
  if (readCookie("csrftoken")) return Promise.resolve();
  csrfReady ??= fetch(`${API_URL}/api/v1/auth/csrf/`, { credentials: "include" }).then(
    () => undefined,
    () => {
      csrfReady = null;
    },
  );
  return csrfReady;
}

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

// Sign-in and public auth calls: a 401 there is the answer, not an
// expired session. Signed-in ones such as `me/` and the resend-link
// button (D-053) do refresh and retry.
const NO_REFRESH = [
  "/api/v1/auth/login/",
  "/api/v1/auth/register/",
  "/api/v1/auth/refresh/",
  "/api/v1/auth/logout/",
  "/api/v1/auth/google/",
  "/api/v1/auth/csrf/",
  "/api/v1/auth/password-reset/",
  "/api/v1/auth/verify-email/",
];

/** Swap the refresh cookie for a new access cookie. False if signed out. */
async function refreshSession(): Promise<boolean> {
  await ensureCsrf();
  const response = await fetch(`${API_URL}/api/v1/auth/refresh/`, {
    method: "POST",
    credentials: "include",
    headers: { "X-CSRFToken": readCookie("csrftoken") ?? "" },
  });
  return response.ok;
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
  const method = options.method ?? "GET";
  const unsafe = !SAFE_METHODS.includes(method);
  if (unsafe) await ensureCsrf();

  const send = async (): Promise<Response> => {
    const headers: Record<string, string> = {};
    // SECURITY: CSRF header on every state-changing request (D-029).
    if (unsafe) headers["X-CSRFToken"] = readCookie("csrftoken") ?? "";
    let body: BodyInit | undefined;
    if (options.body instanceof FormData) {
      body = options.body; // The browser sets the multipart boundary itself.
    } else if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(options.body);
    }
    return fetch(`${API_URL}${path}`, { method, headers, body, credentials: "include" });
  };

  let response = await send();
  const refreshable = path.endsWith("/resend/") || !NO_REFRESH.some((p) => path.startsWith(p));
  if (response.status === 401 && refreshable && (await refreshSession())) {
    response = await send();
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, data);
  return data as T;
}

/**
 * Make sure the access cookie is fresh before opening a WebSocket (the
 * browser sends the cookie with the socket handshake).
 *
 * @returns true if the user is still signed in.
 */
export async function ensureFreshSession(): Promise<boolean> {
  try {
    await api("/api/v1/auth/me/");
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return refreshSession();
    return false;
  }
}

/**
 * Download a file from the API with the user's cookies and save it with a
 * friendly name, e.g. the payment ledger CSV.
 */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const response = await fetch(`${API_URL}${path}`, { credentials: "include" });
  if (!response.ok) throw new ApiError(response.status, null);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
