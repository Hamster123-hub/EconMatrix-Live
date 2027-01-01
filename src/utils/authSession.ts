/**
 * In-memory staff authentication session holder.
 * Keeps the server-issued cryptographic Bearer token strictly in JS memory
 * (never in localStorage or sessionStorage) and automatically attaches it to
 * same-origin /api/* requests while a staff member is signed in.
 */

let activeStaffToken: string | null = null;
let fetchInterceptorInstalled = false;

export function setStaffToken(token: string | null): void {
  activeStaffToken = token && token.trim().length > 0 ? token.trim() : null;
}

export function getStaffToken(): string | null {
  return activeStaffToken;
}

export function clearStaffToken(): void {
  activeStaffToken = null;
}

export function getStaffAuthHeaders(): Record<string, string> {
  if (!activeStaffToken) return {};
  return { Authorization: `Bearer ${activeStaffToken}` };
}

function isSameOriginApiUrl(input: RequestInfo | URL): boolean {
  try {
    const raw =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (!raw) return false;
    if (raw.startsWith('/api/')) return true;

    const parsed = new URL(raw, window.location.origin);
    return parsed.origin === window.location.origin && parsed.pathname.startsWith('/api/');
  } catch {
    return false;
  }
}

export function installStaffAuthFetch(): void {
  if (fetchInterceptorInstalled || typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return;
  }
  fetchInterceptorInstalled = true;

  const nativeFetch = window.fetch.bind(window);
  const wrappedFetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const token = activeStaffToken;
    if (!token || !isSameOriginApiUrl(input)) {
      return nativeFetch(input, init);
    }

    const headers = new Headers(
      init?.headers || (input instanceof Request ? input.headers : undefined)
    );
    if (!headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    if (input instanceof Request && !init) {
      return nativeFetch(new Request(input, { headers }));
    }

    return nativeFetch(input, {
      ...init,
      headers,
    });
  };

  try {
    const desc = Object.getOwnPropertyDescriptor(window, 'fetch');
    if (!desc || desc.writable) {
      window.fetch = wrappedFetch;
    } else if (desc.configurable) {
      Object.defineProperty(window, 'fetch', {
        value: wrappedFetch,
        writable: true,
        configurable: true,
      });
    }
    // If window.fetch is a non-configurable getter, fail gracefully;
    // the server's HttpOnly same-origin session cookie authenticates fetch calls automatically.
  } catch {
    // Graceful fallback to HttpOnly same-origin session cookie
  }
}
