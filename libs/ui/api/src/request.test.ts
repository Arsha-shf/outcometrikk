import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  getTransport,
  request,
  resetTransport,
  setTransport,
  type Transport,
  type TransportRequest,
  type TransportResponse,
} from './index';

afterEach(() => {
  resetTransport();
  vi.unstubAllGlobals();
});

function mockTransportResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): TransportResponse {
  const lower = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
  );
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: {
      get: (name: string) => lower[name.toLowerCase()] ?? null,
    },
    json: async () => body,
    blob: async () => new Blob([JSON.stringify(body)]),
  };
}

describe('API client', () => {
  it('sends same-origin requests with session credentials', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ status: 'ok' }));
    vi.stubGlobal('fetch', fetch);
    await expect(request('/api/health/status')).resolves.toEqual({
      status: 'ok',
    });
    expect(fetch).toHaveBeenCalledWith(
      '/api/health/status',
      expect.objectContaining({ credentials: 'same-origin' }),
    );
  });
  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [400, 'validation'],
    [422, 'validation'],
    [409, 'conflict'],
    [503, 'unavailable'],
  ])('normalizes %i', async (status, kind) => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ detail: 'error' }, { status: Number(status) }),
        ),
    );
    await expect(request('/api/example')).rejects.toMatchObject({
      kind,
      status,
      details: { detail: 'error' },
    });
  });
  it('requires CSRF for mutations and sends an explicit token', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetch);
    await expect(
      request('/api/example', { method: 'POST' }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(fetch).not.toHaveBeenCalled();
    await expect(
      request('/api/example', {
        method: 'POST',
        csrfToken: 'token',
        body: { score: '1.25' },
      }),
    ).resolves.toBeNull();
    expect(fetch.mock.calls[0][1].headers.get('X-CSRFToken')).toBe('token');
    expect(fetch.mock.calls[0][1].body).toBe('{"score":"1.25"}');
  });

  describe('pluggable transport', () => {
    it('routes requests through an injected transport and restores default on reset', async () => {
      const sent: TransportRequest[] = [];
      const customTransport: Transport = {
        getCsrfToken: () => 'jar%2Dcsrf%2Dtoken',
        async send(req) {
          sent.push(req);
          return mockTransportResponse(200, { ok: true });
        },
      };
      const defaultTransport = getTransport();
      setTransport(customTransport);
      expect(getTransport()).toBe(customTransport);

      await expect(
        request('/api/v1/grades/', {
          method: 'POST',
          body: { points: '95.00' },
        }),
      ).resolves.toEqual({ ok: true });

      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({
        path: '/api/v1/grades/',
        method: 'POST',
        body: '{"points":"95.00"}',
      });
      expect(sent[0].headers['Accept']).toBe('application/json');
      expect(sent[0].headers['Content-Type']).toBe('application/json');
      expect(sent[0].headers['X-CSRFToken']).toBe('jar-csrf-token');

      resetTransport();
      expect(getTransport()).toBe(defaultTransport);
    });

    it('prefers explicit csrfToken option over transport getCsrfToken', async () => {
      const send = vi.fn().mockResolvedValue(mockTransportResponse(204, null));
      setTransport({
        getCsrfToken: () => 'jar-token',
        send,
      });

      await expect(
        request('/api/auth/logout/', {
          method: 'POST',
          csrfToken: 'explicit-token',
        }),
      ).resolves.toBeNull();

      expect(send.mock.calls[0][0].headers['X-CSRFToken']).toBe(
        'explicit-token',
      );
    });

    it('maps transport network errors and HTTP error statuses to ApiError', async () => {
      setTransport({
        async send() {
          throw new Error('connection refused');
        },
      });
      await expect(request('/api/health/status')).rejects.toMatchObject({
        kind: 'unavailable',
        status: 0,
      });

      setTransport({
        async send() {
          return mockTransportResponse(403, { detail: 'CSRF failed' });
        },
      });
      await expect(request('/api/v1/publications/')).rejects.toMatchObject({
        kind: 'forbidden',
        status: 403,
        details: { detail: 'CSRF failed' },
      });

      setTransport({
        async send() {
          return mockTransportResponse(404, { detail: 'Not found' });
        },
      });
      await expect(request('/api/v1/missing/')).rejects.toMatchObject({
        kind: 'unexpected',
        status: 404,
      });
    });
  });
});
