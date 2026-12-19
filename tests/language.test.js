'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { freshFS, mkdir, mkfile, runOk, runErr } = require('./helpers.js');

test.beforeEach(() => freshFS());

test('sabihin() supports {} and {n} formatting', () => {
  assert.equal(runOk('sabihin("Kumusta, {}!", "Pilipinas")'), 'Kumusta, Pilipinas!\n');
  assert.equal(runOk('sabihin("{0}-{1}", "a", "b")'), 'a-b\n');
});

test('f-strings evaluate expressions', () => {
  assert.equal(runOk('bilang x = 10\nsabihin(f"x={x}, doble={x * 2}")'), 'x=10, doble=20\n');
});

test('f-strings keep braces that live inside quoted text', () => {
  // A brace in a string literal is part of the expression, not the interpolation.
  assert.equal(runOk("sabihin(f\"{ '}' }\")"), '}\n');
  assert.equal(runOk("sabihin(f\"{ '{' }\")"), '{\n');
  assert.equal(runOk("sabihin(f\"{ 'a' + '}' }\")"), 'a}\n');
  assert.equal(runOk("sabihin(f\"{ '}' + '{' } ok { 1 + 1 }\")"), '}{ ok 2\n');
  // Braces of nested literals still balance, and {{ }} still escape.
  assert.equal(runOk('sabihin(f"{ {a: 1}.a }")'), '1\n');
  assert.equal(runOk('sabihin(f"{{{1 + 1}}}")'), '{2}\n');
  assert.equal(runOk('sabihin("literal { } stays")'), 'literal { } stays\n');
});

test('an interpolation that never closes is a clear error', () => {
  assert.match(runErr("sabihin(f\"{ 'x' \")").message, /Hindi naisara ang expression sa f-string/);
  assert.match(runErr('sabihin(f"{ 1 + }")').message, /./);
});

test('string concatenation stays a string', () => {
  assert.equal(runOk('sabihin("a" + 1)'), 'a1\n');
  assert.equal(runOk('sabihin(1 + "a")'), '1a\n');
});

test('lists concatenate with + and compare structurally', () => {
  assert.equal(runOk('sabihin([1] + [2])'), '[1, 2]\n');
  assert.equal(runOk('sabihin([1, 2] == [1, 2])'), 'totoo\n');
  assert.equal(runOk('sabihin([1, 2] == [2, 1])'), 'mali\n');
});

test('object equality ignores key order', () => {
  assert.equal(runOk('sabihin({a: 1, b: 2} == {b: 2, a: 1})'), 'totoo\n');
  assert.equal(runOk('sabihin({a: 1} == {a: 2})'), 'mali\n');
  assert.equal(runOk('sabihin({a: {b: [1, 2]}} == {a: {b: [1, 2]}})'), 'totoo\n');
});

test('wala only equals wala', () => {
  assert.equal(runOk('sabihin(wala == wala)\nsabihin(wala == 0)\nsabihin(wala == "")'), 'totoo\nmali\nmali\n');
});

test('arithmetic no longer coerces null, booleans, lists or objects', () => {
  for (const source of ['sabihin(wala + 1)', 'sabihin([5] * 2)', 'sabihin({a: 1} + 1)', 'sabihin(totoo + 1)']){
    const error = runErr(source);
    assert.ok(error instanceof Error, source);
    assert.match(error.message, /Hindi mabago sa numero/, source);
    assert.ok(error instanceof (require('../src/interpreter.js').SulatError), 'must be a SulatError: ' + source);
  }
});

test('numeric strings still convert, empty strings are reported clearly', () => {
  assert.equal(runOk('sabihin(numero("12") + 1)'), '13\n');
  assert.match(runErr('sabihin(numero(""))').message, /Walang numero/);
});

test('very small numbers are not printed as zero', () => {
  assert.equal(runOk('sabihin(0.00000000001)'), '1.00e-11\n');
  assert.equal(runOk('sabihin(0.1 + 0.2)'), '0.3\n');
});

test('division by zero is a language error with a line number', () => {
  const error = runErr('bilang a = 1\nsabihin(a / 0)');
  assert.match(error.message, /divide sa zero/);
  assert.equal(error.line, 2);
});

test('pili() runs only the matching case (no silent fallthrough)', () => {
  const out = runOk('bilang x = 2\npili (x) {\n  kaso 1: { sabihin("isa") }\n  kaso 2: { sabihin("dalawa") }\n  kaso 3: { sabihin("tatlo") }\n}');
  assert.equal(out, 'dalawa\n');
});

test('pili() still works with tigil and iba', () => {
  assert.equal(runOk('bilang x = 2\npili (x) {\n  kaso 2: { sabihin("dalawa"); tigil }\n  kaso 3: { sabihin("tatlo") }\n}'), 'dalawa\n');
  assert.equal(runOk('pili (9) { kaso 1: { sabihin("isa") } iba: { sabihin("iba") } }'), 'iba\n');
});

test('ituloy inside pili() continues the enclosing loop', () => {
  const out = runOk([
    'para (bilang i = 1; i <= 3; i = i + 1) {',
    '  pili (i) {',
    '    kaso 2: { ituloy }',
    '    iba: { sabihin(i) }',
    '  }',
    '  sabihin("tapos " + i)',
    '}',
  ].join('\n'));
  // 2 is skipped entirely: neither "2" nor "tapos 2" may appear.
  assert.equal(out, '1\ntapos 1\n3\ntapos 3\n');
});

test('loops: habang, para, bawat, paulit with tigil/ituloy', () => {
  assert.equal(runOk('bilang n = 0\nhabang (n < 3) { sabihin(n)\n n += 1 }'), '0\n1\n2\n');
  assert.equal(runOk('bawat (bilang x sa [1, 2, 3]) { kung (x == 2) { ituloy }\n sabihin(x) }'), '1\n3\n');
  assert.equal(runOk('paulit (2) { sabihin("hi") }'), 'hi\nhi\n');
  assert.equal(runOk('bawat (bilang c sa "abc") { sabihin(c) }'), 'a\nb\nc\n');
});

test('functions, closures and default argument values', () => {
  assert.equal(runOk('gawin doble(n) { ibalik n * 2 }\nsabihin(doble(21))'), '42\n');
  assert.equal(runOk('gawin f(a, b) { ibalik b }\nsabihin(f(1))'), 'wala\n');
  const closure = runOk([
    'gawin counter() {',
    '  bilang c = 0',
    '  ibalik gawin() { c += 1\n ibalik c }',
    '}',
    'bilang g = counter()',
    'g()',
    'sabihin(g())',
  ].join('\n'));
  assert.equal(closure, '2\n');
});

test('classes: constructor, methods, inheritance and magulang', () => {
  const out = runOk([
    'klase Tao {',
    '  gawin bagong(pangalan) { sarili.pangalan = pangalan }',
    '  gawin kumusta() { ibalik "Kumusta, " + sarili.pangalan }',
    '}',
    'klase Guro mana Tao {',
    '  gawin bagong(pangalan, asignatura) {',
    '    magulang.bagong(pangalan)',
    '    sarili.asignatura = asignatura',
    '  }',
    '  gawin kumusta() { ibalik magulang.kumusta() + " (" + sarili.asignatura + ")" }',
    '}',
    'bilang t = Tao("Juan")',
    'sabihin(t.kumusta())',
    'bilang g = Guro("Maria", "Math")',
    'sabihin(g.kumusta())',
  ].join('\n'));
  assert.equal(out, 'Kumusta, Juan\nKumusta, Maria (Math)\n');
});

test('subukan/hawakan catches language errors and itapon values', () => {
  assert.equal(runOk('subukan { sabihin(1 / 0) } hawakan (e) { sabihin("nahuli") }'), 'nahuli\n');
  assert.equal(runOk('subukan { itapon "boom" } hawakan (e) { sabihin(e) }'), 'boom\n');
  assert.equal(runOk('subukan { itapon "boom" } hawakan { sabihin("nahuli") }'), 'nahuli\n');
});

test('sapalaran() stays inside its range', () => {
  const out = runOk('bilang labas = 0\npaulit (300) { bilang v = sapalaran(1, 3)\n kung (v < 1 o v > 3) { labas += 1 } }\nsabihin(labas)');
  assert.equal(out, '0\n');
});

test('kopya() deep-copies a list', () => {
  assert.equal(runOk('bilang a = [1, 2]\nbilang b = kopya(a)\nidagdag(b, 3)\nsabihin(haba(a))\nsabihin(haba(b))'), '2\n3\n');
});

test('saklaw() is inclusive and descending ranges are empty (pinned behaviour)', () => {
  assert.equal(runOk('sabihin(saklaw(1, 3))'), '[1, 2, 3]\n');
  assert.equal(runOk('sabihin(saklaw(3))'), '[1, 2, 3]\n');
  assert.equal(runOk('sabihin(saklaw(5, 1))'), '[]\n');
});
