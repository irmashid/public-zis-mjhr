import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, createRequestAbortController } from '../src/lib/api';
import { handleGlobalApiError } from '../src/App';
import { onRequest as ringkasanOnRequest } from '../functions/ringkasan';

describe('Ketahanan halaman publik /ringkasan & API client', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('PublicDashboardPage tidak memanggil /api/prayer-times dan memakai fallback Maghrib 18:02', () => {
    const filePath = resolve(process.cwd(), 'src/pages/PublicDashboardPage.tsx');
    const source = readFileSync(filePath, 'utf-8');

    expect(source).not.toContain('getPrayerTimes');
    expect(source).not.toContain('prayer-times');
    expect(source).toContain("formatHijriDate(now, '18:02')");
  });

  it('handleGlobalApiError mengabaikan error 401 pada rute publik /ringkasan dan /login', () => {
    const err401 = new ApiError('Unauthorized', 401);

    vi.stubGlobal('window', { location: { pathname: '/ringkasan' } });
    expect(() => handleGlobalApiError(err401, false)).not.toThrow();

    vi.stubGlobal('window', { location: { pathname: '/login' } });
    expect(() => handleGlobalApiError(err401, false)).not.toThrow();
  });

  it('createRequestAbortController membatalkan request setelah timeout 15 detik', () => {
    vi.useFakeTimers();
    const { signal, cleanup } = createRequestAbortController();

    expect(signal.aborted).toBe(false);
    vi.advanceTimersByTime(14_999);
    expect(signal.aborted).toBe(false);

    vi.advanceTimersByTime(1);
    expect(signal.aborted).toBe(true);
    cleanup();
  });

  it('createRequestAbortController meneruskan pembatalan dari external signal dan membersihkan listener', () => {
    vi.useFakeTimers();
    const external = new AbortController();
    const removeSpy = vi.spyOn(external.signal, 'removeEventListener');

    const { signal, cleanup } = createRequestAbortController(external.signal);
    expect(signal.aborted).toBe(false);

    external.abort(new Error('Dibatalkan pemanggil'));
    expect(signal.aborted).toBe(true);

    cleanup();
    expect(removeSpy).toHaveBeenCalledTimes(1);
  });

  it('createRequestAbortController langsung abort bila external signal sudah aborted', () => {
    const external = new AbortController();
    external.abort();

    const { signal, cleanup } = createRequestAbortController(external.signal);
    expect(signal.aborted).toBe(true);
    cleanup();
  });

  it('api.getPublicDashboard meneruskan AbortSignal ke fetch dan membatalkan saat timeout', async () => {
    vi.useFakeTimers();

    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const callerController = new AbortController();
    const promise = api.getPublicDashboard(
      { page: 1, pageSize: 10 },
      { signal: callerController.signal }
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const passedInit = fetchMock.mock.calls[0]?.[1];
    expect(passedInit?.signal).toBeDefined();
    expect(passedInit?.signal?.aborted).toBe(false);

    vi.advanceTimersByTime(15_000);
    await expect(promise).rejects.toThrow();
  });

  it('functions/ringkasan.ts mengirim Cache-Control: public, max-age=0, must-revalidate pada HEAD dan GET', async () => {
    const mockHtml =
      '<!doctype html><html><head><meta property="og:title" content="" /><meta property="og:description" content="" /><meta property="og:image" content="" /><meta name="twitter:card" content="" /></head><body></body></html>';

    const makeContext = (method: 'GET' | 'HEAD') =>
      ({
        request: new Request('https://zis.masjid.id/ringkasan', { method }),
        env: {
          APP_ENV: 'development',
          ASSETS: {
            fetch: async () =>
              new Response(mockHtml, {
                status: 200,
                headers: { 'content-type': 'text/html; charset=utf-8' },
              }),
          },
        },
      }) as unknown as Parameters<typeof ringkasanOnRequest>[0];

    const headRes = await ringkasanOnRequest(makeContext('HEAD'));
    expect(headRes.status).toBe(200);
    expect(headRes.headers.get('Cache-Control')).toBe('public, max-age=0, must-revalidate');
    expect(headRes.headers.get('X-Content-Type-Options')).toBe('nosniff');

    class MockHTMLRewriter {
      on() {
        return this;
      }
      transform(response: Response) {
        return response;
      }
    }
    vi.stubGlobal('HTMLRewriter', MockHTMLRewriter);

    const getRes = await ringkasanOnRequest(makeContext('GET'));
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get('Cache-Control')).toBe('public, max-age=0, must-revalidate');
    expect(getRes.headers.get('X-Frame-Options')).toBe('DENY');
  });
});
