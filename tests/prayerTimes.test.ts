import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../server/app';
import type { Bindings } from '../server/types';
import {
  TEST_JWT_SECRET,
  createActiveSessionRow,
  signTestSessionCookie,
  toSessionRawRow,
} from './helpers/auth';

const FALLBACK_TIMINGS = {
  Subuh: '04:35',
  Dzuhur: '11:58',
  Ashar: '15:18',
  Maghrib: '18:02',
  Isya: '19:14',
};

function createAuthMockD1(): D1Database {
  const session = createActiveSessionRow(1);
  const makePrepared = (query: string) => {
    let vals: unknown[] = [];
    const stmt = {
      bind: (...v: unknown[]) => {
        vals = v;
        return stmt;
      },
      raw: async () => {
        const lower = query.toLowerCase();
        if (lower.includes('from "sessions"')) {
          return [toSessionRawRow(session)];
        }
        if (lower.includes('from "users"')) {
          return [[1, 'petugas1', 'Petugas Satu', 'petugas', 0]];
        }
        return [];
      },
      all: async () => ({ results: [], success: true, meta: {} }),
      first: async () => null,
      run: async () => ({ results: [], success: true, meta: {} }),
    };
    return stmt;
  };
  return {
    prepare: (q: string) => makePrepared(q),
    batch: async () => [],
    exec: async () => ({ count: 0, duration: 0 }),
    dump: async () => new ArrayBuffer(0),
    withSession: () => {
      throw new Error('not implemented');
    },
  } as unknown as D1Database;
}

describe('batas ukuran streaming pada GET /api/prayer-times', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function requestPrayerTimes() {
    const env: Bindings = {
      DB: createAuthMockD1(),
      JWT_SECRET: TEST_JWT_SECRET,
      APP_ENV: 'development',
    };
    const cookie = await signTestSessionCookie({
      id: 1,
      username: 'petugas1',
      fullName: 'Petugas Satu',
      role: 'petugas',
      tv: 0,
    });
    return app.request('/api/prayer-times', { headers: { Cookie: cookie } }, env);
  }

  it('mengembalikan jadwal valid dari upstream saat ukuran <= 20 KB', async () => {
    const validPayload = JSON.stringify({
      status: true,
      data: {
        jadwal: {
          subuh: '04:10',
          dzuhur: '11:45',
          ashar: '15:10',
          maghrib: '17:55',
          isya: '19:05',
        },
      },
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(validPayload, {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': String(validPayload.length),
        },
      })
    );

    const res = await requestPrayerTimes();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { timings: typeof FALLBACK_TIMINGS };
    expect(body.timings.Subuh).toBe('04:10');
    expect(body.timings.Isya).toBe('19:05');
  });

  it('langsung membatalkan stream dan memakai fallback bila Content-Length > 20 KB', async () => {
    const cancelSpy = vi.fn();
    const pullSpy = vi.fn();
    const stream = new ReadableStream(
      {
        pull: pullSpy,
        cancel: cancelSpy,
      },
      { highWaterMark: 0 }
    );
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': String(25 * 1024),
        },
      })
    );

    const res = await requestPrayerTimes();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { timings: typeof FALLBACK_TIMINGS };
    expect(body.timings).toEqual(FALLBACK_TIMINGS);
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(pullSpy).not.toHaveBeenCalled();
  });

  it('membatalkan stream chunked tanpa Content-Length begitu melewati 20 KB', async () => {
    const cancelSpy = vi.fn();
    let chunksSent = 0;
    const chunk = new Uint8Array(8 * 1024).fill(0x61); // 8 KB per chunk
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        chunksSent += 1;
        controller.enqueue(chunk);
        if (chunksSent >= 10) controller.close();
      },
      cancel: cancelSpy,
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      })
    );

    const res = await requestPrayerTimes();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { timings: typeof FALLBACK_TIMINGS };
    expect(body.timings).toEqual(FALLBACK_TIMINGS);
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    // Chunk ke-3 mencapai 24 KB (> 20 KB), sehingga stream berhenti lebih awal sebelum 10 chunk.
    expect(chunksSent).toBeLessThanOrEqual(4);
  });
});
