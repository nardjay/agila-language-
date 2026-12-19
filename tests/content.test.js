'use strict';
/* Guards the learning material: every snippet shipped in the UI must still parse and run,
   and every keyword/builtin must be documented somewhere a learner can find it. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { freshFS, mkdir, mkfile, run, allSnippets, interp } = require('./helpers.js');
const content = require('../src/content.js');

const APP_SOURCE = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');

// Some samples call tanong(); feed them plausible answers (a number 1..100 lets the
// "hula" guessing game terminate).
const ANSWERS = Array.from({ length: 130 }, (_, i) => String(i + 1));

function prepareFS(){
  freshFS({ '/main.agila': '' }, ['/lib']);
  mkfile('/lib/helper.agila', 'gawin doble(x) {\n  ibalik x * 2\n}\ngawin kumusta(sino) {\n  ibalik "Kumusta, " + sino + "!"\n}\n');
}

const decode = text => text
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** The clickable code blocks inside the in-app documentation. */
function docSnippets(){
  const snippets = [];
  const re = /data-code='([\s\S]*?)'/g;
  let match;
  while ((match = re.exec(APP_SOURCE))) snippets.push(decode(match[1]));
  return snippets;
}

test('every example, lesson, challenge and keyword snippet parses', () => {
  const failures = [];
  for (const snippet of allSnippets()){
    try { new interp.Parser(interp.tokenize(snippet.code)).parseProgram(); }
    catch (error) { failures.push(`${snippet.kind} ${snippet.id}: ${error.message} (line ${error.line})`); }
  }
  assert.deepEqual(failures, []);
});

test('every example, lesson, challenge and keyword snippet runs', () => {
  const failures = [];
  for (const snippet of allSnippets()){
    prepareFS();
    const result = run(snippet.code, { input: ANSWERS, timeoutMs: 5000 });
    if (!result.ok) failures.push(`${snippet.kind} ${snippet.id}: ${result.error.message} (line ${result.error.line})`);
  }
  assert.deepEqual(failures, []);
});

test('every documentation code block parses and runs', () => {
  const snippets = docSnippets();
  assert.ok(snippets.length >= 10, 'expected the docs to contain code blocks, found ' + snippets.length);
  const failures = [];
  for (const [index, code] of snippets.entries()){
    prepareFS();
    const result = run(code, { input: ANSWERS, timeoutMs: 5000 });
    if (!result.ok) failures.push(`doc #${index}: ${result.error.message} (line ${result.error.line})\n${code.slice(0, 120)}`);
  }
  assert.deepEqual(failures, []);
});

test('the licence is MIT everywhere it is shown', () => {
  const root = path.join(__dirname, '..');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.license, 'MIT', 'package.json should declare MIT');

  const licence = fs.readFileSync(path.join(root, 'LICENSE.md'), 'utf8');
  assert.match(licence, /^MIT License/, 'LICENSE.md should start with the MIT title');
  assert.match(licence, /Copyright \(c\) 2026 nardjay/, 'LICENSE.md should name the copyright holder');
  assert.match(licence, /THE SOFTWARE IS PROVIDED "AS IS"/, 'LICENSE.md should keep the warranty disclaimer');

  // The in-app panel and the About table must show the same licence, not the old draft.
  const panel = APP_SOURCE.slice(APP_SOURCE.indexOf('function renderLicense'), APP_SOURCE.indexOf('/* ---- Docs ---- */'));
  assert.match(panel, /MIT License/);
  assert.match(panel, /Copyright \(c\) 2026 nardjay/);
  assert.ok(!/NO-SELLING|DRAFT|no-sue/i.test(APP_SOURCE), 'no draft-licence wording should remain in the app');
});

test('challenge hints only name variables that the starter declares', () => {
  // The report caught hint "sabihin(a + b)" against a starter that declares una/pangalawa.
  const challenge = content.CHALLENGES.find(item => item.id === 'challenge-sum');
  assert.match(challenge.starter, /bilang una = 7/);
  assert.match(challenge.starter, /bilang pangalawa = 8/);
  assert.match(challenge.hint, /una \+ pangalawa/);
  assert.doesNotMatch(challenge.hint, /\ba \+ b\b/);

  // The loop hint has to show real syntax, not just the idea of a loop.
  const loop = content.CHALLENGES.find(item => item.id === 'challenge-loop');
  assert.match(loop.hint, /bawat \(bilang i sa saklaw\(1, 5\)\)/);
});

test('challenge expectations are well formed', () => {
  for (const challenge of content.CHALLENGES){
    assert.equal(typeof challenge.expected, 'string', challenge.id);
    assert.ok(challenge.expected.length > 0, challenge.id);
    assert.ok(challenge.expected.endsWith('\n'), challenge.id + ' should end with a newline');
  }
});

test('every keyword is documented in the keyword guide', () => {
  const documented = new Set();
  for (const entry of content.KEYWORD_GUIDE) for (const word of entry.words) documented.add(word);
  for (const alias of Object.keys(interp.KEYWORD_ALIASES)) documented.add(alias);
  const missing = [...interp.KEYWORDS].filter(word => !documented.has(word));
  assert.deepEqual(missing, [], 'keywords with no guide entry: ' + missing.join(', '));
});

test('every lesson states its expected output', () => {
  for (const lesson of content.LESSONS){
    assert.match(lesson.code, /^\/\/ Ipakita ang: .+/m,
      lesson.id + ' should start with a "// Ipakita ang:" goal comment');
  }
});

test('the keyword guide covers class parts and module imports', () => {
  const documented = new Set(content.KEYWORD_GUIDE.flatMap(entry => entry.words));
  // These are easy to miss when writing tutorials: they are contextual (bagong/sarili/
  // magulang) or a builtin (angkat) rather than parser keywords.
  for (const word of ['angkat', 'bagong', 'sarili', 'magulang']){
    assert.ok(documented.has(word), word + ' should have a card in the keyword guide');
  }
});

test('every built-in is mentioned in the docs or the keyword guide', () => {
  const corpus = APP_SOURCE;
  const missing = [...interp.BUILTIN_NAMES].filter(name => !new RegExp('\\b' + name + '\\b').test(corpus));
  assert.deepEqual(missing, [], 'built-ins that are never documented: ' + missing.join(', '));
});

test('every built-in has a working implementation', () => {
  const missing = [...interp.BUILTIN_NAMES].filter(name => !interp.BUILTINS.has(name));
  assert.deepEqual(missing, [], 'built-ins declared but not defined: ' + missing.join(', '));
});

test('every documented built-in appears in a doc example or the reference table', () => {
  const table = APP_SOURCE.slice(APP_SOURCE.indexOf('Mga Madalas Gamitin'), APP_SOURCE.indexOf('Kapag may error'));
  const missing = [...interp.BUILTIN_NAMES].filter(name => !table.includes(name));
  assert.deepEqual(missing, [], 'built-ins missing from the reference table: ' + missing.join(', '));
});

test('the drawer keeps its contents at full width while it animates shut', () => {
  // The report caught the drawer copy re-wrapping on every animation frame when a theme
  // pick auto-closes the panel. Pinning the inner width (and fading it out) stops that.
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  const drawer = css.slice(css.indexOf('.drawer{'), css.indexOf('.drawer-head{'));
  assert.match(css, /\.drawer\{--drawer-w:420px;/, 'the drawer width should come from one variable');
  assert.match(css, /\.drawer\.open\{width:var\(--drawer-w\);/, 'the open width should use that variable');
  assert.match(css, /\.drawer-head,\.drawer-body\{min-width:calc\(var\(--drawer-w\) - 1px\)/,
    'the drawer contents must not shrink below their laid-out width mid-animation');
  assert.match(css, /\.drawer:not\(\.open\) \.drawer-head,\.drawer:not\(\.open\) \.drawer-body\{opacity:0;\}/,
    'the contents should fade while the panel slides shut');
  assert.ok(drawer.length > 0, 'drawer rules should stay grouped together');
  // The narrow and mobile layouts must not inherit the desktop min-width.
  assert.match(css, /@media \(max-width:1000px\)\{\.drawer\{--drawer-w:320px;/, 'tablet width override');
  assert.match(css, /\.drawer-head,\.drawer-body\{min-width:0;\}/, 'the mobile overlay resets the min-width');
});

test('phones get a bottom rail, a slimmer gutter and a shorter terminal', () => {
  // The report caught a 46px vertical rail plus a wide gutter leaving ~28 characters of
  // code width on a 375px phone, and a 260px terminal squeezing the editor in landscape.
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  const block = header => {
    const start = css.indexOf(header);
    assert.ok(start >= 0, header + ' should exist');
    let depth = 0;
    for (let i = css.indexOf('{', start); i < css.length; i++){
      if (css[i] === '{') depth++;
      else if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1);
    }
    throw new Error('unbalanced block: ' + header);
  };

  const phone = block('@media (max-width:700px)');
  assert.match(phone, /\.rail\{order:2;/, 'the rail should be ordered after the editor');
  assert.match(phone, /\.rail\{[^}]*flex-direction:row;/, 'the rail should become a horizontal bar');
  assert.match(phone, /\.rail\{[^}]*overflow-x:auto;/, 'the bottom rail should scroll sideways');
  assert.match(phone, /\.drawer\{position:absolute;top:0;left:0;right:0;bottom:52px;/, 'the overlay must respect the bottom rail');
  assert.match(phone, /\.topbar-actions \.btn span\{display:inline;\}/, 'Takbo/Pause/Step/Tigil keep their labels');
  assert.match(phone, /\.gutter\{min-width:34px;/, 'the gutter should get narrower on phones');
  assert.match(phone, /\.code-area pre,\.code-area textarea\{padding:12px;font-size:min\(var\(--fs\),13px\);\}/,
    'code should shrink but never ignore a smaller user font size');
  assert.match(phone, /\.terminal-pane\{flex:0 1 190px;\}/, 'the terminal should not eat most of the screen');

  const narrow = block('@media (max-width:430px)');
  assert.match(narrow, /font-size:min\(var\(--fs\),12\.5px\)/, 'narrow phones shrink the code a little more');
  assert.match(narrow, /\.gutter\{min-width:26px;/, 'and the gutter along with it');

  const landscape = block('@media (max-height:520px) and (min-width:701px)');
  assert.match(landscape, /\.rail\{flex-wrap:wrap;/, 'short viewports wrap the rail into two columns');
  assert.match(landscape, /\.editor-pane\{min-height:96px;\}/, 'the editor must keep a usable height');
  assert.match(landscape, /\.terminal-pane\{flex:0 1 170px;\}/, 'the terminal shrinks before the editor does');

  assert.match(css, /\.term-out\{flex:1;min-height:0;/, 'the output area must be allowed to shrink and scroll');
});

test('a wrapped header cannot keep the fixed desktop height', () => {
  // The header is a flex item with `flex:0 0 58px`. On a phone it wraps to two rows, so
  // unless the media query resets the basis the box stays 58px: the tricolour accent cuts
  // through the button row and the buttons overlap the first file tab.
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');

  const ruleBody = (text, selector) => {
    const at = text.search(new RegExp('(?:^|[\\s;}])' + selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{'));
    if (at < 0) return null;
    const open = text.indexOf('{', at);
    let depth = 0;
    for (let i = open; i < text.length; i++){
      if (text[i] === '{') depth++;
      else if (text[i] === '}' && --depth === 0) return text.slice(open + 1, i);
    }
    return null;
  };
  const merge = (target, body) => {
    if (!body) return target;
    for (const part of body.split(';')){
      const i = part.indexOf(':');
      if (i > 0) target[part.slice(0, i).trim()] = part.slice(i + 1).trim();
    }
    return target;
  };
  const blockOf = header => {
    const at = css.indexOf(header);
    assert.ok(at >= 0, header + ' should exist');
    let depth = 0;
    for (let i = css.indexOf('{', at); i < css.length; i++){
      if (css[i] === '{') depth++;
      else if (css[i] === '}' && --depth === 0) return css.slice(css.indexOf('{', at) + 1, i);
    }
    throw new Error('unbalanced block: ' + header);
  };

  const base = merge({}, ruleBody(css, '.topbar'));
  assert.equal(base.flex, '0 0 58px', 'desktop keeps the fixed 58px header');
  assert.equal(base.height, '58px');

  for (const header of ['@media (max-width:700px)', '@media (max-height:520px) and (min-width:701px)',
    '@media (max-height:520px) and (max-width:700px)']){
    const decls = merge({ ...base }, ruleBody(blockOf(header), '.topbar'));
    const basis = decls['flex-basis'] || (decls.flex || '').split(/\s+/)[2];
    assert.equal(basis, 'auto', header + ' must let the header size itself to its wrapped rows');
    assert.equal(decls.height, 'auto', header + ' must not pin the header height');
    assert.match(decls['min-height'], /^\d+px$/, header + ' should still keep a minimum header height');
  }

  // In landscape the icon buttons share the brand's row instead of taking a second one.
  assert.match(blockOf('@media (max-height:520px) and (max-width:700px)'),
    /\.topbar-actions\{flex:0 1 auto;\}/, 'landscape keeps one header row');
});
