import { drizzle } from 'drizzle-orm/d1';
import { resolvePublicHijriYear } from '../server/services/dashboardService';
import { optionalHijriYearSchema } from '../shared/schemas';
import { ORGANIZATION } from '../shared/constants';
import { getCanonicalOrigin } from '../shared/publicOrigin';
import { applySecurityHeaders } from '../shared/securityHeaders';

interface Env {
  ASSETS: Fetcher;
  DB?: D1Database;
  APP_ENV?: string;
  APP_ORIGIN?: string;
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

  try {
    const canonicalOrigin = getCanonicalOrigin(context.env, context.request.url);
    const url = new URL(context.request.url);
    const rawPeriode = url.searchParams.get('periode');
    let periode: string | undefined;

    if (rawPeriode !== null && rawPeriode.trim().length > 0) {
      const parsedPeriode = optionalHijriYearSchema.safeParse(rawPeriode);
      if (!parsedPeriode.success || !parsedPeriode.data) {
        const headers = new Headers({
          Location: `${canonicalOrigin}/ringkasan`,
          'Cache-Control': 'no-store',
        });
        applySecurityHeaders(headers);
        return new Response(null, { status: 302, headers });
      }
      periode = parsedPeriode.data;

      if (context.env.DB) {
        const known = await resolvePublicHijriYear(drizzle(context.env.DB), periode);
        if (!known) {
          const headers = new Headers({
            Location: `${canonicalOrigin}/ringkasan`,
            'Cache-Control': 'no-store',
          });
          applySecurityHeaders(headers);
          return new Response(null, { status: 302, headers });
        }
        periode = known;
      }
    }

    const assetResponse = await context.env.ASSETS.fetch(
      new Request(new URL('/index.html', canonicalOrigin))
    );

    if (method === 'HEAD') {
      assetResponse.body?.cancel().catch(() => {});
      const headers = new Headers(assetResponse.headers);
      headers.set('content-type', 'text/html; charset=utf-8');
      headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
      applySecurityHeaders(headers);
      return new Response(null, { status: assetResponse.status, headers });
    }

    const title = `Laporan Penerimaan ZIS — ${ORGANIZATION.name}`;
    const description =
      `Informasi transparansi penerimaan Zakat Fitrah (Uang & Beras), Zakat Mal, dan Infaq bagi jama'ah ${ORGANIZATION.name} (IRMASHID).`;
    const ogImageUrl = periode
      ? `${canonicalOrigin}/api/og-ringkasan?periode=${encodeURIComponent(periode)}`
      : `${canonicalOrigin}/api/og-ringkasan`;

    const rewriter = new HTMLRewriter()
      .on('meta[property="og:title"]', {
        element(el) {
          el.setAttribute('content', title);
        },
      })
      .on('meta[property="og:description"]', {
        element(el) {
          el.setAttribute('content', description);
        },
      })
      .on('meta[property="og:image"]', {
        element(el) {
          el.setAttribute('content', ogImageUrl);
        },
      })
      .on('meta[name="twitter:card"]', {
        element(el) {
          el.setAttribute('content', 'summary_large_image');
        },
      });

    const rewritten = rewriter.transform(assetResponse);
    const headers = new Headers(rewritten.headers);
    headers.set('content-type', 'text/html; charset=utf-8');
    headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    applySecurityHeaders(headers);

    return new Response(rewritten.body, {
      status: assetResponse.status,
      headers,
    });
  } catch (err) {
    const errName = err instanceof Error ? err.name : 'UnknownError';
    console.error('[Ringkasan Error]', { name: errName });
    const headers = new Headers({
      'Cache-Control': 'no-store',
    });
    applySecurityHeaders(headers);
    return new Response(
      method === 'HEAD' ? null : 'Gagal memuat halaman ringkasan.',
      { status: 500, headers }
    );
  }
};
