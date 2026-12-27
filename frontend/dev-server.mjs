import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
// 5500 is an origin the backend allows (CORS_ORIGINS); on other ports the AI sign-in is blocked.
const DEFAULT_PORT = Number.parseInt(process.env.PORT ?? '5500', 10);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
};

function loadRewrites() {
  const vercelConfigPath = path.join(ROOT_DIR, 'vercel.json');
  try {
    const raw = fs.readFileSync(vercelConfigPath, 'utf8');
    const parsed = JSON.parse(raw);
    const rewrites = Array.isArray(parsed.rewrites) ? parsed.rewrites : [];
    return new Map(
      rewrites
        .filter((rule) => typeof rule?.source === 'string' && typeof rule?.destination === 'string')
        .map((rule) => [rule.source, rule.destination]),
    );
  } catch {
    return new Map();
  }
}

const REWRITES = loadRewrites();

// The same protection headers as online, so a local test finds a page that they would break.
function loadHeaders() {
  try {
    const { headers = [] } = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'vercel.json'), 'utf8'));
    return Object.fromEntries((headers.find((rule) => rule.source === '/(.*)')?.headers ?? []).map((h) => [h.key, h.value]));
  } catch {
    return {};
  }
}

const SAFE_HEADERS = loadHeaders();

function resolveRequestPath(urlPathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPathname);
  } catch {
    return null;
  }

  const rewritten = REWRITES.get(decoded) ?? (decoded === '/' ? '/index.html' : decoded);
  const relative = rewritten.replace(/^\/+/, '');
  const resolved = path.resolve(ROOT_DIR, relative);

  if (resolved !== ROOT_DIR && !resolved.startsWith(ROOT_DIR + path.sep)) {
    return null;
  }

  try {
    const stat = fs.statSync(resolved);
    if (stat.isDirectory()) {
      const indexFile = path.join(resolved, 'index.html');
      if (fs.existsSync(indexFile)) return indexFile;
      return null;
    }
    return resolved;
  } catch {
    return null;
  }
}

function sendError(res, status, message) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(message);
}

function handleRequest(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendError(res, 405, 'Method Not Allowed');
    return;
  }

  const reqUrl = new URL(req.url ?? '/', 'http://localhost');
  const filePath = resolveRequestPath(reqUrl.pathname);

  if (!filePath) {
    sendError(res, 404, `Not Found: ${reqUrl.pathname}`);
    return;
  }

  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
  const baseHeaders = {
    ...SAFE_HEADERS,
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
  };

  const rangeHeader = req.headers.range;
  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
    if (!match) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }

    const start = match[1] ? Number.parseInt(match[1], 10) : 0;
    const end = match[2] ? Math.min(Number.parseInt(match[2], 10), stat.size - 1) : stat.size - 1;

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }

    res.writeHead(206, {
      ...baseHeaders,
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Content-Length': end - start + 1,
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    ...baseHeaders,
    'Content-Length': stat.size,
  });

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  fs.createReadStream(filePath).pipe(res);
}

function startServer(port, attemptsLeft = 20) {
  const server = http.createServer(handleRequest);

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && !process.env.PORT && attemptsLeft > 0) {
      startServer(port + 1, attemptsLeft - 1);
      return;
    }
    console.error(`Failed to start dev server: ${err.message}`);
    process.exit(1);
  });

  server.listen(port, () => {
    console.log(`Aeolus AI dev server running at:`);
    console.log(`  Landing:   http://localhost:${port}/`);
    console.log(`  Dashboard: http://localhost:${port}/dashboard`);
  });
}

startServer(DEFAULT_PORT);
