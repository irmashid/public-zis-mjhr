import { ImageResponse } from 'workers-og';
import { drizzle } from 'drizzle-orm/d1';
import {
  resolvePublicHijriYear,
  getDashboardSummary,
} from '../../server/services/dashboardService';
import { optionalHijriYearSchema } from '../../shared/schemas';
import { ORGANIZATION } from '../../shared/constants';
import { getCanonicalOrigin } from '../../shared/publicOrigin';
import { applySecurityHeaders } from '../../shared/securityHeaders';

interface Env {
  DB: D1Database;
  APP_ENV?: string;
  APP_ORIGIN?: string;
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

function sanitizeOgText(raw: string): string {
  // workers-og menampilkan entity HTML (seperti &amp; dan &#39;) apa adanya,
  // jadi cukup buang delimiter tag (< dan >) agar aman tanpa merusak teks.
  return raw.replace(/[<>]/g, '');
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const method = context.request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    const headers = new Headers({
      Allow: 'GET, HEAD',
      'Cache-Control': 'no-store',
    });
    applySecurityHeaders(headers);
    return new Response(null, { status: 405, headers });
  }

  let canonicalOrigin: string | null = null;
  try {
    canonicalOrigin = getCanonicalOrigin(context.env, context.request.url);
    const url = new URL(context.request.url);
    const rawPeriode = url.searchParams.get('periode');
    let requestedYear: string | undefined;

    if (rawPeriode !== null && rawPeriode.trim().length > 0) {
      const parsedPeriode = optionalHijriYearSchema.safeParse(rawPeriode);
      if (!parsedPeriode.success || !parsedPeriode.data) {
        const headers = new Headers({ 'Cache-Control': 'no-store' });
        applySecurityHeaders(headers);
        return new Response('Parameter periode tidak valid.', { status: 400, headers });
      }
      requestedYear = parsedPeriode.data;
    }

    const db = drizzle(context.env.DB);
    const targetYear = await resolvePublicHijriYear(db, requestedYear);
    if (!targetYear) {
      const headers = new Headers({ 'Cache-Control': 'no-store' });
      applySecurityHeaders(headers);
      return new Response('Periode tidak ditemukan.', { status: 404, headers });
    }

    // Normalisasi cache key di Cloudflare Cache API bila tersedia (bukan *.pages.dev / tanpa caches).
    const cacheKeyUrl = new URL('/api/og-ringkasan', canonicalOrigin);
    if (requestedYear) {
      cacheKeyUrl.searchParams.set('periode', targetYear);
    }
    const cacheKey = new Request(cacheKeyUrl.toString(), { method: 'GET' });
    const edgeCache =
      typeof caches !== 'undefined' && 'default' in caches
        ? (caches as unknown as { default: Cache }).default
        : null;

    if (edgeCache && method === 'GET') {
      try {
        const cached = await edgeCache.match(cacheKey);
        if (cached) return cached;
      } catch {
        // Fallback tanpa cache jika runtime tidak mendukung Cache API.
      }
    }

    const summary = await getDashboardSummary(db, targetYear);

    const totalUang = summary.uangTotal + summary.malTotal + summary.infaqTotal;
    const totalBeras = summary.berasTotal;
    const totalMuzakki = summary.totalMuzakki;
    const totalTransactions = summary.totalTransactions;
    const safeYear = sanitizeOgText(targetYear);

    const html = `<div style="display: flex; flex-direction: column; justify-content: space-between; width: 1200px; height: 630px; background-color: #F8F9F7; padding: 56px 64px; font-family: sans-serif; color: #141A17;">
  <div style="display: flex; flex-direction: column; gap: 12px;">
    <div style="display: flex; align-items: center; gap: 12px;">
      <div style="display: flex; background-color: #0F5132; color: #FFFFFF; padding: 8px 18px; border-radius: 999px; font-size: 20px; font-weight: 600;">Laporan Publik ZIS • ${safeYear}</div>
    </div>
    <div style="display: flex; font-size: 46px; font-weight: 700; color: #141A17; margin-top: 8px;">${sanitizeOgText(ORGANIZATION.name)}</div>
    <div style="display: flex; font-size: 24px; color: #4D5953;">Ringkasan Penerimaan Zakat Fitrah, Zakat Mal & Infaq (IRMASHID)</div>
  </div>
  <div style="display: flex; gap: 24px; width: 100%;">
    <div style="display: flex; flex-direction: column; flex: 1; background-color: #FFFFFF; border: 2px solid #E2E6E1; border-radius: 16px; padding: 28px 32px;">
      <div style="display: flex; font-size: 20px; color: #4D5953; margin-bottom: 10px;">Total Penerimaan Uang</div>
      <div style="display: flex; font-size: 38px; font-weight: 700; color: #0F5132;">${sanitizeOgText(formatRupiah(totalUang))}</div>
      <div style="display: flex; font-size: 18px; color: #7A8680; margin-top: 8px;">Zakat Uang, Mal & Infaq</div>
    </div>
    <div style="display: flex; flex-direction: column; flex: 1; background-color: #FFFFFF; border: 2px solid #E2E6E1; border-radius: 16px; padding: 28px 32px;">
      <div style="display: flex; font-size: 20px; color: #4D5953; margin-bottom: 10px;">Total Beras Terkumpul</div>
      <div style="display: flex; font-size: 38px; font-weight: 700; color: #0F5132;">${sanitizeOgText(totalBeras.toFixed(1))} Liter</div>
      <div style="display: flex; font-size: 18px; color: #7A8680; margin-top: 8px;">Zakat Fitrah Beras</div>
    </div>
    <div style="display: flex; flex-direction: column; flex: 1; background-color: #FFFFFF; border: 2px solid #E2E6E1; border-radius: 16px; padding: 28px 32px;">
      <div style="display: flex; font-size: 20px; color: #4D5953; margin-bottom: 10px;">Total Muzakki</div>
      <div style="display: flex; font-size: 38px; font-weight: 700; color: #141A17;">${totalMuzakki} Jiwa</div>
      <div style="display: flex; font-size: 18px; color: #7A8680; margin-top: 8px;">Dari ${totalTransactions} transaksi</div>
    </div>
  </div>
  <div style="display: flex; justify-content: space-between; align-items: center; border-top: 2px solid #E2E6E1; padding-top: 20px; font-size: 18px; color: #7A8680;">
    <div style="display: flex;">Transparansi Penerimaan ZIS • IRMASHID</div>
    <div style="display: flex;">Diperbarui berkala setiap 10 menit</div>
  </div>
</div>`;

    const headers = new Headers({
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=600, s-maxage=600',
    });
    applySecurityHeaders(headers);
    headers.set('Cross-Origin-Resource-Policy', 'cross-origin');

    if (method === 'HEAD') {
      return new Response(null, { status: 200, headers });
    }

    const response = new ImageResponse(html, {
      width: 1200,
      height: 630,
    });

    if (!response.ok) {
      throw new Error(`ImageResponse status ${response.status}`);
    }

    const pngBuffer = await response.arrayBuffer();
    if (pngBuffer.byteLength === 0) {
      throw new Error('ImageResponse menghasilkan body kosong');
    }

    const outHeaders = new Headers(response.headers);
    outHeaders.set('Content-Type', 'image/png');
    outHeaders.set('Content-Length', String(pngBuffer.byteLength));
    outHeaders.set('Cache-Control', 'public, max-age=600, s-maxage=600');
    applySecurityHeaders(outHeaders);
    outHeaders.set('Cross-Origin-Resource-Policy', 'cross-origin');

    const finalResponse = new Response(pngBuffer, {
      status: 200,
      headers: outHeaders,
    });

    if (edgeCache) {
      context.waitUntil(edgeCache.put(cacheKey, finalResponse.clone()));
    }

    return finalResponse;
  } catch (err) {
    const errName = err instanceof Error ? err.name : 'UnknownError';
    console.error('[OG Ringkasan Error]', { name: errName });
    if (canonicalOrigin) {
      const headers = new Headers({
        Location: new URL(ORGANIZATION.logoPath, canonicalOrigin).toString(),
        'Cache-Control': 'no-store',
      });
      applySecurityHeaders(headers);
      return new Response(null, { status: 302, headers });
    }
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    applySecurityHeaders(headers);
    return new Response('Gagal menghasilkan gambar ringkasan.', { status: 500, headers });
  }
};