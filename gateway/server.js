import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHttpServer, envPort, listen, readJson, requestJson, router, sendJson, serviceUrl } from '../shared/http.js';
import { MonitoringFacade } from './monitoring-facade.js';

const ROOT = new URL('..', import.meta.url);
const KANDANG_URL = serviceUrl('KANDANG_URL', 3001);
const LAPORAN_URL = serviceUrl('LAPORAN_URL', 3002);
const NOTIFIKASI_URL = serviceUrl('NOTIFIKASI_URL', 3003);

const HTML = 'text/html; charset=utf-8';
const JS = 'text/javascript; charset=utf-8';
const STATIC_FILES = new Map([
  ['/', ['public/index.html', HTML]],
  ['/index.html', ['public/index.html', HTML]],
  ['/app.js', ['public/app.js', JS]],
  ['/efek.js', ['public/efek.js', JS]],
  ['/styles.css', ['public/styles.css', 'text/css; charset=utf-8']],
  ['/shared/date.js', ['shared/date.js', JS]],
  ['/shared/rules.js', ['shared/rules.js', JS]],
]);

const facade = new MonitoringFacade({ kandangUrl: KANDANG_URL, laporanUrl: LAPORAN_URL, notifikasiUrl: NOTIFIKASI_URL });

async function proxy(url, serviceName, body) {
  const { status, data } = await requestJson(url, {
    method: body === undefined ? 'GET' : 'POST',
    body,
    serviceName,
  });
  return [status, data];
}

function filterKandang(url) {
  const kandangId = url.searchParams.get('kandangId');
  return kandangId ? `?kandangId=${encodeURIComponent(kandangId)}` : '';
}

const api = router([
  { method: 'GET', path: /^\/api\/monitoring$/, handler: async () => [200, await facade.ringkasan()] },
  { method: 'GET', path: /^\/api\/kandang$/, handler: () => proxy(`${KANDANG_URL}/kandang`, 'kandang') },
  { method: 'POST', path: /^\/api\/kandang$/, handler: async ({ req }) => proxy(`${KANDANG_URL}/kandang`, 'kandang', await readJson(req)) },
  { method: 'GET', path: /^\/api\/laporan$/, handler: ({ url }) => proxy(`${LAPORAN_URL}/laporan${filterKandang(url)}`, 'laporan') },
  { method: 'POST', path: /^\/api\/laporan$/, handler: async ({ req }) => proxy(`${LAPORAN_URL}/laporan`, 'laporan', await readJson(req)) },
  { method: 'GET', path: /^\/api\/notifikasi$/, handler: ({ url }) => proxy(`${NOTIFIKASI_URL}/notifikasi${filterKandang(url)}`, 'notifikasi') },
]);

async function sendFile(res, [path, type]) {
  const body = await readFile(fileURLToPath(new URL(path, ROOT)));
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': body.length,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; img-src 'self' data:",
  });
  res.end(body);
}

const server = createHttpServer(async (req, res, url) => {
  const file = req.method === 'GET' ? STATIC_FILES.get(url.pathname) : undefined;
  if (file) return sendFile(res, file);
  const [status, body] = await api(req, url);
  sendJson(res, status, body);
});

// Hanya gateway yang boleh dibuka ke luar (GATEWAY_HOST=0.0.0.0 di Codespaces); layanan internal tetap di 127.0.0.1.
listen(server, envPort('GATEWAY_PORT', 3000), 'Website Lapor Ayam (gateway)', process.env.GATEWAY_HOST || '127.0.0.1');
