'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { freshFS, mkdir, mkfile, runOk, runErr, interp } = require('./helpers.js');

const TOOLS = 'sabihin("loading tools")\ngawin doble(x) { ibalik x * 2 }\n';

test.beforeEach(() => {
  freshFS({ '/main.agila': '' }, ['/lib']);
  mkfile('/lib/tools.agila', TOOLS);
});

test('relative imports resolve against the importing file', () => {
  mkfile('/lib/consumer.agila', 'bilang t = angkat("tools.agila")\nsabihin(t.doble(21))');
  // Everything here behaves as if /lib/consumer.agila were the entry file.
  const out = runOk('bilang t = angkat("tools.agila")\nsabihin(t.doble(21))', { importer: '/lib/consumer.agila' });
  assert.match(out, /42/);
});

test('root-anchored imports still work', () => {
  assert.match(runOk('bilang t = angkat("lib/tools.agila")\nsabihin(t.doble(4))'), /8/);
  assert.match(runOk('bilang t = angkat("/lib/tools.agila")\nsabihin(t.doble(4))'), /8/);
});

test('the .agila extension is optional', () => {
  assert.match(runOk('bilang t = angkat("lib/tools")\nsabihin(t.doble(1))'), /2/);
});

test('a module runs once per program, later imports reuse the cache', () => {
  const out = runOk('bilang a = angkat("/lib/tools.agila")\nbilang b = angkat("/lib/tools.agila")\nsabihin(a == b)');
  const loads = out.split('\n').filter(line => line === 'loading tools').length;
  assert.equal(loads, 1, 'module side effects must not run twice: ' + JSON.stringify(out));
  assert.match(out, /totoo/);
});

test('the cache is reset between runs', () => {
  runOk('angkat("/lib/tools.agila")');
  const second = runOk('angkat("/lib/tools.agila")');
  assert.match(second, /loading tools/);
});

test('cyclic imports report a Filipino error instead of overflowing the stack', () => {
  mkfile('/lib/a.agila', 'bilang b = angkat("b.agila")');
  mkfile('/lib/b.agila', 'bilang a = angkat("a.agila")');
  const error = runErr('angkat("/lib/a.agila")');
  assert.match(error.message, /Paikot ang angkat/);
  assert.match(error.message, /a\.agila -> .*b\.agila/);
});

test('a missing module lists the paths that were tried', () => {
  const error = runErr('angkat("wala.agila")');
  assert.match(error.message, /Hindi mahanap/);
  assert.match(error.message, /Tiningnan ang/);
  assert.match(error.message, /wala\.agila/);
});

test('built-in modules are still available and are locked', () => {
  assert.equal(runOk('bilang m = angkat("math")\nsabihin(m.ugat(144))'), '12\n');
  const error = runErr('bilang m = angkat("math")\nm.pi = 999');
  assert.match(error.message, /naka-lock/);
  // The shared stdlib is unaffected for the next program.
  assert.equal(runOk('bilang m = angkat("math")\nsabihin(m.pi > 3)'), 'totoo\n');
});

test('built-in functions cannot be mutated either', () => {
  assert.match(runErr('ugat.hacked = 1').message, /naka-lock/);
});

test('angka() failures inside a module keep a useful message', () => {
  mkfile('/lib/broken.agila', 'kung { }');
  const error = runErr('angkat("/lib/broken.agila")');
  assert.match(error.message, /Error sa loob ng "\/lib\/broken\.agila"/);
});
