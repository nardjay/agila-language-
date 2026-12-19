'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { freshFS, runOk, runErr, interp } = require('./helpers.js');

test.beforeEach(() => freshFS());

test('unlimited recursion becomes a catchable language error, not a host RangeError', () => {
  const error = runErr('gawin f(n) { ibalik f(n + 1) }\nf(0)');
  assert.ok(error instanceof interp.SulatError, 'expected SulatError, got ' + error.name);
  assert.match(error.message, /Sobrang lalim ng tawag/);
  assert.equal(error.line, 1); // reported at the recursive call site
});

test('deep recursion is still allowed below the limit', () => {
  assert.equal(runOk('gawin suma(n) { kung (n <= 0) { ibalik 0 }\n ibalik n + suma(n - 1) }\nsabihin(suma(200))'), '20100\n');
});

test('the recursion error can be caught by subukan/hawakan', () => {
  assert.equal(runOk('subukan { gawin f() { ibalik f() }\nf() } hawakan (e) { sabihin("nahuli") }'), 'nahuli\n');
});

test('deeply nested expressions fail with a language error and a position', () => {
  const source = 'sabihin(' + '('.repeat(400) + '1' + ')'.repeat(400) + ')';
  const error = runErr(source);
  assert.ok(error instanceof interp.SulatError, 'expected SulatError, got ' + error.name);
  assert.match(error.message, /Sobrang lalim ng expression/);
  assert.equal(error.line, 1);
});

test('runtime errors always carry a line and column, even from coercion helpers', () => {
  // num()/addVals() have no AST node of their own; without position forwarding these
  // surfaced as "Error sa linya 0" with no snippet and no caret.
  const cases = [
    ['sabihin([1] + 2)', 1],
    ['bilang a = 1\nsabihin([1] + 2)', 2],
    ['sabihin(wala + 1)', 1],
    ['sabihin("a" - 1)', 1],
    ['sabihin(-[1])', 1],
    ['sabihin(numero("abc"))', 1],
    ['sabihin(letra("abc", []))', 1],
    ['sabihin(1 / 0)', 1],
    ['sabihin(5 % 0)', 1],
    ['bilang l = [1]\nsabihin(l[[]])', 2],
    ['bilang t = {a: 1}\nsabihin(t.a + [])', 2],
  ];
  for (const [source, line] of cases){
    const error = runErr(source);
    assert.ok(error instanceof interp.SulatError, source + ' should raise SulatError');
    assert.ok(error.line > 0, source + ' reported line 0: ' + error.message);
    assert.equal(error.line, line, source + ' reported the wrong line');
    assert.ok(error.col > 0, source + ' reported column 0');
  }
});

test('errors inside f-strings point at the real line', () => {
  const error = runErr('bilang x = 1\nbilang y = 2\n\nsabihin(f"{x + zzz}")');
  assert.equal(error.line, 4);
  assert.match(error.message, /Hindi kilala ang "zzz"/);
});

test('stop cannot be swallowed by hawakan', () => {
  const error = runErr('subukan { sabihin("a") } hawakan (e) { sabihin("nahuli") }', { stop: true });
  assert.match(error.message, /Pinigil ang program/);
});

test('the tick limit is fatal even inside subukan', () => {
  const error = runErr('subukan { paulit (50) { sabihin(1) } } hawakan (e) { sabihin("hinuli ko") }', { limit: 3 });
  assert.match(error.message, /Masyadong matagal/);
  assert.ok(error.fatal);
});

test('unknown names explain what to do', () => {
  const error = runErr('sabihin(bago)');
  assert.match(error.message, /Hindi kilala ang "bago"/);
  assert.equal(error.line, 1);
});

test('calling a non-function is a language error', () => {
  assert.match(runErr('bilang a = 5\na()').message, /Hindi ito gawain/);
});

test('reserved property names are refused instead of polluting prototypes', () => {
  assert.match(runErr('bilang obj = {}\nobj["__proto__"] = 1').message, /reserved property/);
  assert.equal(runOk('bilang obj = {}\nsabihin(obj["constructor"])'), 'wala\n');
});

test('indexing past the end returns wala instead of crashing', () => {
  assert.equal(runOk('bilang a = [1, 2]\nsabihin(a[99])\nsabihin(a[-1])'), 'wala\n2\n');
});

test('assigning to a string character is refused', () => {
  assert.match(runErr('bilang s = "abc"\ns[0] = "x"').message, /Hindi mababago ang character/);
});
