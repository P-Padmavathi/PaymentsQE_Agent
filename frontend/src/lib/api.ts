const BASE = "/api";
const TIMEOUT_MS = 10_000;

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(`${BASE}${path}`, {
      method,
      signal: controller.signal,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!res.ok) {
      let code = "UNKNOWN_ERROR";
      let message = `HTTP ${res.status}`;
      try {
        const err = await res.json();
        code = err.code ?? code;
        message = err.message ?? message;
      } catch {
        /* empty */
      }
      throw new ApiError(code, message, res.status);
    }

    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError("REQUEST_TIMEOUT", "Request timed out — backend may be unavailable", 0);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body: unknown) => request<T>("POST", path, body),
  put: <T>(path: string, body: unknown) => request<T>("PUT", path, body),
  delete: <T>(path: string) => request<T>("DELETE", path),
  upload: async <T>(path: string, formData: FormData, timeoutMs = 60_000): Promise<T> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${BASE}${path}`, {
        method: "POST",
        signal: controller.signal,
        body: formData,
      });
      if (!res.ok) {
        let code = "UNKNOWN_ERROR";
        let message = `HTTP ${res.status}`;
        try {
          const err = await res.json();
          code = err.code ?? code;
          message = err.detail ?? err.message ?? message;
        } catch { /* empty */ }
        throw new ApiError(code, message, res.status);
      }
      return res.json() as Promise<T>;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw new ApiError("REQUEST_TIMEOUT", "Upload timed out — file may be too large", 0);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  },
};
