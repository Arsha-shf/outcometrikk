import http from 'k6/http';
import {
  setTransport,
  type Transport,
  type TransportRequest,
  type TransportResponse,
} from '@outcometrik/api';
import { ensureK6Globals } from './runtime';

const UUID_PATTERN =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const NUMERIC_SEGMENT_PATTERN = /\/\d+(?=\/|$)/g;

/**
 * Normalizes dynamic path parameters (UUIDs, numeric IDs) and strips query
 * strings so Prometheus/Grafana endpoint metrics stay low-cardinality.
 */
function normalizeEndpointTag(method: string, path: string): string {
  const pathname = path.split('?')[0] ?? path;
  const normalized = pathname
    .replace(UUID_PATTERN, ':id')
    .replace(NUMERIC_SEGMENT_PATTERN, '/:id');
  return `${method} ${normalized}`;
}

function getHeaderCaseInsensitive(
  headers: Record<string, string>,
  name: string,
): string | null {
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return value;
    }
  }
  return null;
}

function readCookieFromJar(
  baseUrl: string,
  cookieName: string,
): string | undefined {
  const jar = http.cookieJar();
  const cookies = jar.cookiesForURL(baseUrl);
  const values = cookies[cookieName];
  if (Array.isArray(values) && values.length > 0 && values[0]) {
    return values[0];
  }
  return undefined;
}

export function createK6Transport(rawBaseUrl: string): Transport {
  const baseUrl = rawBaseUrl.replace(/\/+$/, '');

  return {
    getCsrfToken(): string | undefined {
      return readCookieFromJar(baseUrl, 'csrftoken');
    },

    async send(req: TransportRequest): Promise<TransportResponse> {
      const url = `${baseUrl}${req.path}`;
      const isBinary =
        req.headers['Accept'] === 'application/pdf' ||
        req.headers['Accept'] === 'text/csv';

      const response = http.request(req.method, url, req.body ?? null, {
        headers: req.headers,
        redirects: 0,
        timeout: `${req.timeoutMs ?? 10_000}ms`,
        responseType: isBinary ? 'binary' : 'text',
        tags: {
          name: normalizeEndpointTag(req.method, req.path),
        },
      });

      if (response.status === 0 || response.error_code !== 0) {
        throw new Error(
          response.error || `k6 network error (code=${response.error_code})`,
        );
      }

      const headersMap = response.headers ?? {};

      return {
        status: response.status,
        ok: response.status >= 200 && response.status < 300,
        headers: {
          get(name: string): string | null {
            return getHeaderCaseInsensitive(headersMap, name);
          },
        },
        async json(): Promise<unknown> {
          if (typeof response.body === 'string') {
            return JSON.parse(response.body);
          }
          if (response.body instanceof ArrayBuffer) {
            const bytes = new Uint8Array(response.body);
            let text = '';
            for (let i = 0; i < bytes.length; i += 1) {
              text += String.fromCharCode(bytes[i]);
            }
            return JSON.parse(text);
          }
          return null;
        },
        async blob(): Promise<Blob> {
          const contentType =
            getHeaderCaseInsensitive(headersMap, 'Content-Type') ?? '';
          if (response.body instanceof ArrayBuffer) {
            return new Blob([response.body], { type: contentType });
          }
          if (typeof response.body === 'string') {
            return new Blob([response.body], { type: contentType });
          }
          return new Blob([], { type: contentType });
        },
      };
    },
  };
}

export function installK6Transport(baseUrl: string): void {
  ensureK6Globals();
  setTransport(createK6Transport(baseUrl));
}
