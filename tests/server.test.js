'use strict';
/* The dev server is small, but it is the only process that exposes files over the
   network, so its guards are tested: traversal, dotfiles, encoding errors, methods. */
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { createServer, resolveTarget, ROOT } = require('../scripts/serve.js');

let server, base;

test.before(async () => {
  server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => new Promise(resolve => server.close(resolve)));

/** Raw request so paths are sent exactly as written (fetch/URL would normalise them). */
function request(pathname, method = 'GET'){
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: server.address().port, path: pathname, method }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('serves the app shell and its runtime assets', async () => {
  const page = await request('/');
  assert.equal(page.status, 200);
  assert.match(page.headers['content-type'], /text\/html/);
  assert.match(page.body, /<div id="app"|<div id='app'/);

  const css = await request('/styles.css');
  assert.equal(css.status, 200);
  assert.match(css.headers['content-type'], /text\/css/);
  assert.ok(css.body.length > 1000);

  const script = await request('/src/app.js');
  assert.equal(script.status, 200);
  assert.match(script.headers['content-type'], /javascript/);
  assert.match(script.body, /function init\(/);
});

test('keeps repository metadata and tests private', async () => {
  for (const pathname of ['/package.json', '/package-lock.json', '/README.md', '/LICENSE.md',
    '/.gitignore', '/.github/workflows/ci.yml', '/tests/language.test.js', '/scripts/serve.js',
    '/agila.html', '/node_modules/jsdom/package.json', '/node_modules/']){
    const response = await request(pathname);
    assert.equal(response.status, 404, pathname + ' must not be served');
  }
});

test('rejects encoded traversal attempts', async () => {
  const attempts = [
    '/..%2f..%2fetc/passwd',
    '/%2e%2e/%2e%2e/etc/passwd',
    '/src/..%2f..%2fpackage.json',
    '/src/%2e%2e/%2e%2e/package.json',
    '/src/..%5c..%5cpackage.json',
  ];
  for (const pathname of attempts){
    const response = await request(pathname);
    assert.ok(response.status === 400 || response.status === 404, pathname + ' returned ' + response.status);
    assert.ok(!response.body.includes('"name": "agila-language"'), pathname + ' leaked package.json');
  }
});

test('answers 400 for malformed percent-encoding instead of crashing', async () => {
  const response = await request('/%E0%A4%A');
  assert.equal(response.status, 400);
  assert.match(response.body, /Bad Request/);
  // The server is still alive afterwards.
  assert.equal((await request('/')).status, 200);
});

test('supports HEAD and refuses other methods', async () => {
  const head = await request('/', 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  assert.ok(Number(head.headers['content-length']) > 0);

  const post = await request('/', 'POST');
  assert.equal(post.status, 405);
  assert.equal(post.headers.allow, 'GET, HEAD');
});

test('resolveTarget never escapes the project root', () => {
  for (const attempt of ['/../etc/passwd', '/src/../../etc/passwd', '/.env', '/.git/config']){
    const result = resolveTarget(attempt);
    assert.ok(result.error, attempt + ' should be rejected');
  }
  assert.equal(resolveTarget('/').file, require('node:path').join(ROOT, 'index.html'));
  assert.equal(resolveTarget('/src/app.js').file, require('node:path').join(ROOT, 'src', 'app.js'));
});
