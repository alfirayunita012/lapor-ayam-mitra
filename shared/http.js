import http from 'node:http';
import { AppError, NotFoundError, PayloadTooLargeError, ServiceUnavailableError, ValidationError } from './errors.js';

export function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

export async function readJson(req, limit = 16_384) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new PayloadTooLargeError('Data yang dikirim terlalu besar');
    chunks.push(chunk);
  }
  if (!size) throw new ValidationError('Body JSON wajib diisi');
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ValidationError('Format JSON tidak valid');
  }
}

export function router(routes) {
  return async (req, url) => {
    for (const route of routes) {
      if (route.method !== req.method) continue;
      const match = url.pathname.match(route.path);
      if (match) return route.handler({ req, url, params: match.groups ?? {} });
    }
    throw new NotFoundError('Rute tidak ditemukan');
  };
}

export function createHttpServer(handle) {
  return http.createServer(async (req, res) => {
    try {
      await handle(req, res, new URL(req.url, 'http://127.0.0.1'));
    } catch (error) {
      const status = error instanceof AppError ? error.status : 500;
      if (status === 500) console.error(error);
      if (res.headersSent) {
        res.destroy();
        return;
      }
      sendJson(res, status, { error: status === 500 ? 'Terjadi kesalahan internal pada server' : error.message });
    }
  });
}

export function createJsonService(routes) {
  const handle = router(routes);
  return createHttpServer(async (req, res, url) => {
    const [status, body] = await handle(req, url);
    sendJson(res, status, body);
  });
}

export function envPort(name, fallback) {
  const port = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error(`${name} tidak valid`);
  return port;
}

export function serviceUrl(name, fallbackPort) {
  return (process.env[name] ?? `http://127.0.0.1:${fallbackPort}`).replace(/\/+$/, '');
}

export function listen(server, port, name, host = '127.0.0.1') {
  server.on('error', (error) => {
    console.error(`${name} gagal berjalan di port ${port}: ${error.message}`);
    process.exit(1);
  });
  server.listen(port, host, () => console.log(`${name} berjalan di http://${host}:${port}`));
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

export async function requestJson(url, { method = 'GET', body, serviceName = 'layanan', timeoutMs = 3000 } = {}) {
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ServiceUnavailableError(`Layanan ${serviceName} tidak dapat dihubungi`);
  }
  try {
    return { status: response.status, data: await response.json() };
  } catch {
    throw new ServiceUnavailableError(`Respons layanan ${serviceName} tidak valid`);
  }
}
