// Worker untuk ideaskuching.org
// - Hantar www.ideaskuching.org ke ideaskuching.org (301)
// - Terima borang hubungi di POST /api/hubungi dan hantar ke e-mel persatuan melalui Resend
// - Hidangkan fail statik dari binding ASSETS
// - Tambah pengepala keselamatan dan cache

const APEX = 'ideaskuching.org';
const TURNSTILE = 'https://challenges.cloudflare.com';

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
    `script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com ${TURNSTILE}`,
    `frame-src ${TURNSTILE}`,
    `connect-src 'self' https://cloudflareinsights.com ${TURNSTILE}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' mailto:",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; '),
};

// ---------- Borang hubungi ----------

// Nilai pilihan "Tujuan" dalam borang BM (index.html) dan BI (en/index.html).
const TOPIK = [
  'Daftar minat keahlian IDEAS Kuching',
  'Permohonan sukarelawan teknologi',
  'Kerjasama komuniti / rakan strategik',
  'Pertanyaan umum',
  'Membership interest — IDEAS Kuching',
  'Technology volunteer application',
  'Community / strategic partnership inquiry',
  'General inquiry',
];

const MAX_BODY = 16 * 1024;
const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;
const PHONE_RE = /^\+?[0-9][0-9\-\s()]{6,19}$/;

// Kod ralat sahaja; teks BM/BI dipaparkan oleh laman.js.
function json(data, status = 200) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    ...SECURITY_HEADERS,
  };
  return new Response(JSON.stringify(data), { status, headers });
}

// Satu baris: buang aksara kawalan dan baris baharu (elak suntikan pengepala), potong ruang.
const oneLine = (v) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
// Berbilang baris: kekalkan baris baharu, buang aksara kawalan lain.
const multiLine = (v) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();

function validate(form) {
  const data = {
    topik: oneLine(form.get('topik')),
    lokasi: oneLine(form.get('lokasi')),
    nama: oneLine(form.get('nama')),
    hubung: oneLine(form.get('hubung')),
    mesej: multiLine(form.get('mesej')),
    bahasa: form.get('bahasa') === 'en' ? 'en' : 'ms',
  };
  data.emel = EMAIL_RE.test(data.hubung) && data.hubung.length <= 254 ? data.hubung.toLowerCase() : '';
  const medan = [];
  if (!TOPIK.includes(data.topik)) medan.push('topik');
  if (data.lokasi.length > 150) medan.push('lokasi');
  if (data.nama.length < 2 || data.nama.length > 100) medan.push('nama');
  if (!data.emel && !PHONE_RE.test(data.hubung)) medan.push('hubung');
  if (data.mesej.length < 3 || data.mesej.length > 3000) medan.push('mesej');
  return { data, medan };
}

async function verifyTurnstile(token, ip, secret) {
  if (!token || !secret) return false;
  const body = new FormData();
  body.append('secret', secret);
  body.append('response', token);
  if (ip) body.append('remoteip', ip);
  try {
    const res = await fetch(`${TURNSTILE}/turnstile/v0/siteverify`, { method: 'POST', body });
    const out = await res.json();
    return out.success === true;
  } catch {
    return false;
  }
}

async function sendEmail(env, d) {
  const lines = [
    `Tujuan:          ${d.topik}`,
    `Nama:            ${d.nama}`,
    `Untuk dihubungi: ${d.hubung}`,
    `Komuniti:        ${d.lokasi || '-'}`,
    `Bahasa laman:    ${d.bahasa === 'en' ? 'English' : 'Bahasa Melayu'}`,
    '',
    'Mesej:',
    d.mesej,
    '',
    '--',
    d.emel
      ? 'Dihantar melalui borang hubungi di ideaskuching.org. Tekan Reply untuk membalas terus kepada pengirim.'
      : 'Dihantar melalui borang hubungi di ideaskuching.org. Pengirim memberi nombor telefon, bukan e-mel.',
  ];
  const subject = `[Laman] ${d.topik} — ${d.nama}${d.lokasi ? ` (${d.lokasi})` : ''}`.slice(0, 180);

  // Ujian tempatan: jangan hantar e-mel sebenar.
  if (env.RESEND_API_KEY === 'ujian-tempatan') {
    console.log(`E-MEL UJIAN\nSubjek: ${subject}\nBalas kepada: ${d.emel || '-'}\n${lines.join('\n')}`);
    return true;
  }

  const message = { from: env.EMAIL_FROM, to: [env.EMAIL_TO], subject, text: lines.join('\n') };
  if (d.emel) message.reply_to = `${d.nama.replace(/["<>]/g, '')} <${d.emel}>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(message),
  });
  if (!res.ok) console.error('Resend gagal', res.status, await res.text());
  return res.ok;
}

async function handleContact(request, env) {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return json({ ok: false, ralat: 'asal' }, 403);

  if (!env.RESEND_API_KEY || !env.TURNSTILE_SECRET_KEY || !env.EMAIL_TO || !env.EMAIL_FROM) {
    console.error('Borang hubungi belum dikonfigurasi (rahsia atau pemboleh ubah hilang).');
    return json({ ok: false, ralat: 'belum-sedia' }, 503);
  }

  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (env.HUBUNGI_LIMITER) {
    const { success } = await env.HUBUNGI_LIMITER.limit({ key: ip || 'tiada-ip' });
    if (!success) return json({ ok: false, ralat: 'had' }, 429);
  }

  const length = Number(request.headers.get('Content-Length') || 0);
  if (length > MAX_BODY) return json({ ok: false, ralat: 'besar' }, 413);

  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ ok: false, ralat: 'baca' }, 400);
  }

  // Medan perangkap: manusia tidak nampak medan ini, bot selalunya mengisinya.
  if (oneLine(form.get('laman_web'))) return json({ ok: true });

  const { data, medan } = validate(form);
  if (medan.length) return json({ ok: false, ralat: 'medan', medan }, 422);

  const human = await verifyTurnstile(form.get('cf-turnstile-response'), ip, env.TURNSTILE_SECRET_KEY);
  if (!human) return json({ ok: false, ralat: 'turnstile' }, 400);

  const sent = await sendEmail(env, data);
  if (!sent) return json({ ok: false, ralat: 'hantar' }, 502);
  return json({ ok: true });
}

// ---------- Laman ----------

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

    if (url.pathname === '/api/hubungi') {
      if (request.method !== 'POST') {
        return new Response('Kaedah tidak dibenarkan', {
          status: 405,
          headers: { Allow: 'POST', 'X-Robots-Tag': 'noindex, nofollow', ...SECURITY_HEADERS },
        });
      }
      return handleContact(request, env);
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Kaedah tidak dibenarkan', {
        status: 405,
        headers: { Allow: 'GET, HEAD', ...SECURITY_HEADERS },
      });
    }

    const assetResponse = await env.ASSETS.fetch(request);

    // Naik taraf ubah hala kanonik ASSETS (307/308 seperti /en -> /en/, /index.html -> /) kepada 301 kekal untuk SEO.
    if ((assetResponse.status === 307 || assetResponse.status === 308) && assetResponse.headers.get('Location')) {
      const location = new URL(assetResponse.headers.get('Location'), url);
      return new Response(null, {
        status: 301,
        headers: {
          Location: location.pathname + location.search,
          'Cache-Control': 'public, max-age=3600',
          ...SECURITY_HEADERS,
        },
      });
    }

    let response = new Response(assetResponse.body, assetResponse);

    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      response.headers.set(name, value);
    }

    // Halang domain sandaran (seperti *.workers.dev) daripada diindeks sebagai kandungan pendua.
    const isLocalHost = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (url.hostname !== APEX && !isLocalHost) {
      response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    } else if (response.status === 404) {
      response.headers.set('X-Robots-Tag', 'noindex, follow');
    }

    const type = response.headers.get('Content-Type') || '';
    if (type.toLowerCase() === 'text/html') {
      response.headers.set('Content-Type', 'text/html; charset=utf-8');
    }

    const isSeoMetaFile =
      url.pathname === '/robots.txt' ||
      url.pathname === '/sitemap.xml' ||
      url.pathname === '/manifest.webmanifest';

    if (response.status === 200 && (url.pathname.startsWith('/assets/') || url.pathname === '/favicon.ico')) {
      // Imej, fon dan ikon: cache 30 hari di pelayar, semak semula selepas itu.
      response.headers.set('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=86400');
    } else if (response.status === 200 && isSeoMetaFile) {
      response.headers.set('Cache-Control', 'public, max-age=3600, must-revalidate');
    } else if (type.includes('text/html') || type.includes('text/css')) {
      response.headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    }

    // Masukkan kunci awam Turnstile ke dalam borang (kunci ujian semasa pembangunan tempatan).
    if (type.includes('text/html') && env.TURNSTILE_SITE_KEY) {
      response = new HTMLRewriter()
        .on('.cf-turnstile', { element: (el) => el.setAttribute('data-sitekey', env.TURNSTILE_SITE_KEY) })
        .transform(response);
    }

    return response;
  },
};
