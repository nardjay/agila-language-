#!/usr/bin/env node
'use strict';
/* Zero-dependency static server: `npm start` then open http://localhost:8080.
   The app also works by opening index.html directly from disk. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://' + (request.headers.host || 'localhost'));
  let pathname = decodeURIComponent(url.pathname);
  if (pathname.endsWith('/')) pathname += 'index.html';
  const filePath = path.join(ROOT, path.normalize(pathname));
  if (!filePath.startsWith(ROOT)){ response.writeHead(403); response.end('Forbidden'); return; }
  fs.readFile(filePath, (error, data) => {
    if (error){
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Hindi mahanap: ' + pathname);
      return;
    }
    response.writeHead(200, {
      'Content-Type': TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    response.end(data);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`AGILA dev server: http://localhost:${PORT} (serving ${ROOT})`);
});
