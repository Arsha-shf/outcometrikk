import { ApiError } from './errors';
import type { ApiErrorKind } from './types';

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  csrfToken?: string;
}

export interface TransportRequest {
  path: `/api/${string}`;
  method: string;
  headers: Record<string, string>;
  body?: string;
  cache?: RequestCache;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface TransportResponse {
  status: number;
  ok: boolean;
  headers: {
    get(name: string): string | null;
  };
  json(): Promise<unknown>;
  blob(): Promise<Blob>;
}

export interface Transport {
  send(req: TransportRequest): Promise<TransportResponse>;
  getCsrfToken?(): string | undefined;
}

function readBrowserCsrfToken(): string | undefined {
  if (typeof document === 'undefined') return undefined;
  return document.cookie
    .split('; ')
    .find((c) => c.startsWith('csrftoken='))
    ?.slice(10);
}

export const browserFetchTransport: Transport = {
  getCsrfToken: readBrowserCsrfToken,
  async send(req: TransportRequest): Promise<TransportResponse> {
    const signal = AbortSignal.any([
      AbortSignal.timeout(req.timeoutMs ?? 10_000),
      ...(req.signal ? [req.signal] : []),
    ]);
    return fetch(req.path, {
      method: req.method,
      headers: new Headers(req.headers),
      credentials: 'same-origin',
      redirect: 'error',
      cache: req.cache,
      signal,
      body: req.body,
    });
  },
};

let activeTransport: Transport = browserFetchTransport;

export function setTransport(transport: Transport): void {
  activeTransport = transport;
}

export function resetTransport(): void {
  activeTransport = browserFetchTransport;
}

export function getTransport(): Transport {
  return activeTransport;
}

function normalizeHeaders(input?: HeadersInit): Record<string, string> {
  const result: Record<string, string> = {};
  if (!input) return result;
  if (Array.isArray(input)) {
    for (const [key, value] of input) {
      result[key] = value;
    }
    return result;
  }
  if (typeof Headers !== 'undefined' && input instanceof Headers) {
    input.forEach((value, key) => {
      result[key] = value;
    });
    return result;
  }
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) result[key] = String(value);
  }
  return result;
}

export async function request<T>(
  path: `/api/${string}`,
  options: RequestOptions = {},
): Promise<T> {
  if (!path.startsWith('/api/') || path.includes('\\'))
    throw new Error('Expected a same-origin API path');
  const { body, csrfToken, ...init } = options;
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = normalizeHeaders(init.headers);
  headers['Accept'] = 'application/json';
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const token = csrfToken ?? activeTransport.getCsrfToken?.();
    if (!token) throw new ApiError('forbidden', 0, 'A CSRF token is required');
    headers['X-CSRFToken'] = decodeURIComponent(token);
  }
  let response: TransportResponse;
  try {
    response = await activeTransport.send({
      path,
      method,
      headers,
      cache: init.cache,
      signal: init.signal ?? undefined,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError('unavailable', 0);
  }
  let data: unknown = null;
  try {
    data = response.status === 204 ? null : await response.json();
  } catch {
    if (response.ok) throw new ApiError('unexpected', response.status);
  }
  if (!response.ok) {
    const kind: ApiErrorKind =
      response.status === 401
        ? 'unauthorized'
        : response.status === 403
          ? 'forbidden'
          : response.status === 400 || response.status === 422
            ? 'validation'
            : response.status === 409
              ? 'conflict'
              : response.status >= 500
                ? 'unavailable'
                : 'unexpected';
    throw new ApiError(kind, response.status, data);
  }
  return data as T;
}
