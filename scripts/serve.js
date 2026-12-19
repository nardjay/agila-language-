#!/usr/bin/env node
'use strict';
/* Zero-dependency static server for local development.
 *
 *   npm start                     # http://127.0.0.1:8080
 *   PORT=3000 npm start
 *   HOST=0.0.0.0 npm start        # containers/preview environments
 *   node scripts/serve.js --port 3000 --host 0.0.0.0
 *
 * Only the files the app actually needs are served (index.html, styles.css, src/ and
 * docs/). Dotfiles, the repository metadata and the test suite stay private even if the
 * server is reachable from another machine.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function readFlag(argv, name){
  const index = argv.indexOf('--' + name);
  return index !== -1 && argv[index + 1] ? argv[index + 1] : null;
}

const PORT = Number(readFlag(process.argv, 'port') || process.env.PORT || 8080);
const HOST = readFlag(process.argv, 'host') || process.env.HOST || '127.0.0.1';

/* Runtime assets only: a short allowlist beats serving the whole checkout. */
const PUBLIC_FILES = new Set(['index.html', 'styles.css']);
const PUBLIC_DIRS = new Set(['src', 'docs']);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
};

/**
 * Map a request path to a file inside ROOT, or null when it must not be served.
 * Rejects traversal, dotfiles, absolute paths and anything outside the allowlist.
 */
function resolveTarget(pathname){
  let relative;
  try { relative = decodeURIComponent(pathname); } catch { return { error: 400 }; }
  if (relative.includes('\0')) return { error: 400 };
  if (relative === '' || relative === '/') return { file: path.join(ROOT, 'index.html') };
  if (relative.endsWith('/')) return { error: 404 };

  const parts = relative.split('/').filter(Boolean);
  // "..", "." and dotfiles ("\.git", ".env") never reach the file system.
  if (parts.some(part => part === '..' || part.startsWith('.'))) return { error: 404 };
  const normalized = parts.join('/');
  const allowed = PUBLIC_FILES.has(normalized) || (parts.length > 1 && PUBLIC_DIRS.has(parts[0]));
  if (!allowed) return { error: 404 };

  const file = path.resolve(ROOT, normalized);
  // Belt and braces: the resolved path must stay inside ROOT (sibling prefixes included).
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return { error: 404 };
  return { file };
}

function send(response, status, body, headers = {}){
  const payload = Buffer.from(body, 'utf8');
  response.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': payload.length,
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  response.end(payload);
}

function createServer(){
  return http.createServer((request, response) => {
    const method = request.method || 'GET';
    if (method !== 'GET' && method !== 'HEAD'){
      send(response, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
      return;
    }

    let pathname;
    try { pathname = new URL(request.url, 'http://localhost').pathname; }
    catch { send(response, 400, 'Bad Request'); return; }

    const target = resolveTarget(pathname);
    if (target.error === 400){ send(response, 400, 'Bad Request: hindi wasto ang URL encoding.'); return; }
    if (target.error || !target.file){ send(response, 404, 'Hindi mahanap: ' + pathname); return; }

    fs.readFile(target.file, (error, data) => {
      if (error){ send(response, 404, 'Hindi mahanap: ' + pathname); return; }
      response.writeHead(200, {
        'Content-Type': TYPES[path.extname(target.file).toLowerCase()] || 'application/octet-stream',
        'Content-Length': data.length,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(method === 'HEAD' ? undefined : data);
    });
  });
}

if (require.main === module){
  createServer().listen(PORT, HOST, () => {
    console.log(`AGILA dev server: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT} (serving ${ROOT})`);
  });
}

module.exports = { createServer, resolveTarget, ROOT };
