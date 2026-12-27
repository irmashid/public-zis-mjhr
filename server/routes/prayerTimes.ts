import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import type { AppEnv } from '../types';

const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_UPSTREAM_BYTES = 20 * 1024;

function isValidTime(value: unknown): value is string {
  return typeof value === 'string' && TIME_HH_MM_REGEX.test(value);
}

async function readResponseTextWithLimit(
  res: Response,
  maxBytes: number
): Promise<string | null> {
  const contentLengthHeader = res.headers.get('content-length');
  if (contentLengthHeader !== null) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
  }

  if (!res.body) {
    return null;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } catch {
    await reader.cancel().catch(() => {});
    return null;
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8').decode(combined);
}

export const prayerTimesRoutes = new Hono<AppEnv>();

prayerTimesRoutes.get('/', authMiddleware, async (c) => {
  // Hitung tanggal hari ini dalam WIB (UTC+7)
  const nowWib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const yyyy = nowWib.getUTCFullYear();
  const mm = String(nowWib.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(nowWib.getUTCDate()).padStart(2, '0');
  const dateStr = `${yyyy}-${mm}-${dd}`;

  // Fallback akurat jadwal sholat Jakarta Utara (Kemenag RI / NU)
  let timings = {
    Subuh: '04:35',
    Dzuhur: '11:58',
    Ashar: '15:18',
    Maghrib: '18:02',
    Isya: '19:14',
  };

  try {
    const res = await fetch(
      `https://api.myquran.com/v2/sholat/jadwal/1301/${yyyy}/${mm}/${dd}`,
      {
        signal: AbortSignal.timeout(3000),
        cf: { cacheTtl: 3600 },
      } as RequestInit
    );
    const contentType = res.headers.get('content-type') ?? '';
    if (res.ok && contentType.toLowerCase().includes('application/json')) {
      const rawText = await readResponseTextWithLimit(res, MAX_UPSTREAM_BYTES);
      if (rawText !== null) {
        const json = JSON.parse(rawText) as {
          status?: boolean;
          data?: {
            jadwal?: {
              subuh?: string;
              dzuhur?: string;
              ashar?: string;
              maghrib?: string;
              isya?: string;
            };
          };
        };
        const j = json?.data?.jadwal;
        if (
          j &&
          isValidTime(j.subuh) &&
          isValidTime(j.dzuhur) &&
          isValidTime(j.ashar) &&
          isValidTime(j.maghrib) &&
          isValidTime(j.isya)
        ) {
          timings = {
            Subuh: j.subuh,
            Dzuhur: j.dzuhur,
            Ashar: j.ashar,
            Maghrib: j.maghrib,
            Isya: j.isya,
          };
        }
      }
    }
  } catch {
    // Gunakan fallback jika jaringan lambat atau tidak tersedia
  }

  c.header('Cache-Control', 'private, max-age=300');
  return c.json({
    location: 'Jakarta Utara',
    date: dateStr,
    timings,
  });
});
