'use strict';
/* Static guard for the UI's HTML assembly.
 *
 * src/app.js builds panels with template literals assigned to innerHTML, so every
 * dynamic value must pass through esc() from src/interpreter.js. This test scans those
 * assignments and fails when a new interpolation arrives without escaping, which is how
 * a refactor would otherwise reintroduce an XSS hole. Run-time behaviour is covered by
 * tests/dom.test.js ("code and file names are escaped, not injected as HTML").
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');

/* Values that are numbers, booleans or internal constants (never user text). Keep this
   list short and specific; anything that can hold a file name, a path or user input has
   to be wrapped in esc(). */
const ALLOWED = new Set([
  'i', 'index', 'total', 'completed.size', 'CHALLENGES.length', 'rows.length',
  'examples.length', 'themeHtml', 'fontHtml',
  'state.fontSize', 'state.tabSize',
  "state.showGutter?'on':''", 'state.showGutter',
  "state.autoRun?'on':''", 'state.autoRun',
  "state.autoCloseSidebar?'on':''", 'state.autoCloseSidebar',
  "state.tabAutocomplete?'on':''", 'state.tabAutocomplete',
  "completed.has(challenge.id)?'<span class=\"ir-type\">Done</span>':''",
  "completed.has(example.id)?'<span class=\"ir-type\">Done</span>':''",
  "i===1?`<span class=\"keyword-alias-label\">o ${/^[A-Za-z_]/.test(word)?'alias':'simbolo'}</span>`:''",
  "item.separator", "item.id || ''", 'item.icon || \'\'',
  'ex.diff', 'ex.id', 'ex.level', 'level.id', 'lesson.id', 'lesson.level',
  'challenge.id', 'challenge.level',
  "challenge.level==='Beginner'?'easy':challenge.level==='Intermediate'?'mid':'hard'",
  "lesson.level==='Beginner'?'easy':'mid'",
  "{ easy:'Easy', mid:'Mid', hard:'Hard' }[ex.diff]", 'dl', 'LESSONS.length',
  "completed.has(lesson.id) ? '<span class=\"ir-type\">Tapos na</span>' : ''",
  "openLessonHints.has(lesson.id) ? ' open' : ''",
  "completed.has(lesson.id) ? 'Alisin ang marka' : 'Markahan na tapos'",
  "/^[A-Za-z_]/.test(word)?'alias':'simbolo'",
]);

const skipString = (src, start) => {
  const quote = src[start];
  let i = start + 1;
  while (i < src.length){
    if (src[i] === '\\'){ i += 2; continue; }
    if (src[i] === quote) return i + 1;
    i++;
  }
  return i;
};

/** Given the index just after `${`, return the index just after the matching `}`. */
function scanExpression(src, start){
  let i = start;
  let depth = 1;
  while (i < src.length){
    const c = src[i];
    if (c === '\\'){ i += 2; continue; }
    if (c === '`'){ i = scanTemplate(src, i); continue; }
    if (c === '"' || c === "'"){ i = skipString(src, i); continue; }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i + 1;
    i++;
  }
  return i;
}

/** Given the index of an opening backtick, return the index just after the closing one. */
function scanTemplate(src, start){
  let i = start + 1;
  while (i < src.length){
    const c = src[i];
    if (c === '\\'){ i += 2; continue; }
    if (c === '`') return i + 1;
    if (c === '$' && src[i + 1] === '{'){ i = scanExpression(src, i + 2); continue; }
    i++;
  }
  return i;
}

/** Every `${...}` in a template body, including those inside nested templates such as
    `${rows.map(row => `<b>${row.name}</b>`)}`. */
function interpolations(body){
  const found = [];
  const scan = text => {
    let i = 0;
    while (i < text.length){
      if (text[i] === '\\'){ i += 2; continue; }
      if (text[i] === '`'){
        const end = scanTemplate(text, i);
        found.push(...interpolations(text.slice(i + 1, end - 1)));
        i = end;
        continue;
      }
      if (text[i] === '$' && text[i + 1] === '{'){
        const end = scanExpression(text, i + 2);
        const expression = text.slice(i + 2, end - 1);
        found.push(expression.trim());
        scan(expression);                      // templates nested in the expression
        i = end;
        continue;
      }
      i++;
    }
  };
  scan(body);
  return found;
}

/** Every `innerHTML = <template literal>` statement in the source. */
function innerHtmlBlocks(source){
  const blocks = [];
  const marker = /\.innerHTML\s*=\s*/g;
  let match;
  while ((match = marker.exec(source))){
    const start = match.index + match[0].length;
    if (source[start] !== '`') continue;
    const end = scanTemplate(source, start);
    blocks.push({
      line: source.slice(0, match.index).split('\n').length,
      body: source.slice(start + 1, end - 1),
    });
  }
  return blocks;
}

function isSafeExpression(expr){
  if (!expr) return true;
  if (expr.includes('esc(')) return true;
  if (ALLOWED.has(expr)) return true;
  if (/^['"][^'"]*['"]$/.test(expr)) return true;   // a plain string literal
  return false;
}

test('every dynamic innerHTML interpolation is escaped with esc()', () => {
  const offenders = [];
  for (const block of innerHtmlBlocks(SOURCE)){
    for (const expr of interpolations(block.body)){
      if (!isSafeExpression(expr)) offenders.push(`line ${block.line}: \${${expr}}`);
    }
  }
  assert.deepEqual(offenders, [],
    'unescaped values in innerHTML — wrap them in esc() or add a justified entry to ALLOWED');
});

test('the scan really sees the panels (guards against a silent no-op)', () => {
  const blocks = innerHtmlBlocks(SOURCE);
  assert.ok(blocks.length >= 12, 'expected at least 12 template innerHTML assignments, found ' + blocks.length);
  const expressions = blocks.flatMap(block => interpolations(block.body));
  assert.ok(expressions.some(expr => expr.includes('esc(')), 'expected escaped interpolations to be scanned');
  assert.ok(expressions.length > 30, 'expected many interpolations, found ' + expressions.length);
});

test('HTML is never assembled through the other injection sinks', () => {
  for (const banned of ['outerHTML', 'insertAdjacentHTML', 'document.write']){
    assert.ok(!new RegExp('\\b' + banned.replace('.', '\\.') + '\\s*[=(]').test(SOURCE),
      banned + ' is not used in src/app.js');
  }
});
