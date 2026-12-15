// Worker untuk ideaskuching.org
// - Hantar www.ideaskuching.org ke ideaskuching.org (301)
// - Hidangkan fail statik dari binding ASSETS
// - Tambah pengepala keselamatan dan cache

const APEX = 'ideaskuching.org';

const SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'Content-Security-Policy': [
    "default-src 'self'",
    "img-src 'self' data:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com",
    "connect-src 'self' https://cloudflareinsights.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' mailto:",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; '),
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const isWww = url.hostname === `www.${APEX}`;
    const isProdHttp = url.protocol === 'http:' && (url.hostname === APEX || isWww);
    if (isWww || isProdHttp) {
      url.hostname = APEX;
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Kaedah tidak dibenarkan', {
        status: 405,
        headers: { Allow: 'GET, HEAD', ...SECURITY_HEADERS },
      });
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const response = new Response(assetResponse.body, assetResponse);

    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      response.headers.set(name, value);
    }

    const type = response.headers.get('Content-Type') || '';
    if (response.status === 200 && url.pathname.startsWith('/assets/')) {
      // Imej, fon dan ikon: cache 30 hari di pelayar, semak semula selepas itu.
      response.headers.set('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=86400');
    } else if (type.includes('text/html') || type.includes('text/css')) {
      response.headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    }

    return response;
  },
};
