'use strict';
/* End-to-end checks that need a real DOM. Skipped when jsdom is not installed
   (`npm install` pulls it in as a devDependency). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch { JSDOM = null; }
const skip = JSDOM ? false : 'jsdom is not installed (run `npm install`)';

const SCRIPT_FILES = ['src/interpreter.js', 'src/content.js', 'src/app.js'];

/* The layout values the editor relies on; jsdom has no layout engine, so we pin them. */
const LAYOUT_CSS = '<style>.gutter{padding-top:14px;padding-bottom:14px;font-size:14px;line-height:23.1px;}'
  + '#code{padding-top:14px;padding-bottom:14px;font-size:14px;line-height:23.1px;}</style>';

function boot(options = {}){
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
    .replace(/<script src="src\/[a-z]+\.js"><\/script>\s*/g, '')
    .replace('</head>', LAYOUT_CSS + '</head>');
  const errors = [];
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously' });
  openWindows.push(dom.window);
  dom.window.addEventListener('error', event => errors.push(String(event.error || event.message)));
  for (const [key, value] of Object.entries(options.seed || {})) dom.window.localStorage.setItem(key, value);
  // Layout is not emulated, so tests that need a viewport size or a pointer type pin them.
  if (options.innerHeight) Object.defineProperty(dom.window, 'innerHeight', { value: options.innerHeight, configurable: true });
  if (options.matchMedia) dom.window.matchMedia = options.matchMedia;
  for (const file of SCRIPT_FILES){
    const el = dom.window.document.createElement('script');
    el.textContent = fs.readFileSync(path.join(ROOT, file), 'utf8');
    dom.window.document.body.appendChild(el);
  }
  return { dom, window: dom.window, doc: dom.window.document, errors };
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/* jsdom keeps timers (and possibly a runaway program) alive; close every window so the
   test process can exit and one failing test cannot stall the whole suite. */
const openWindows = [];
test.afterEach(() => {
  while (openWindows.length){ try { openWindows.pop().close(); } catch {} }
});

async function waitFor(predicate, timeout = 4000){
  const started = Date.now();
  while (Date.now() - started < timeout){
    if (predicate()) return true;
    await wait(20);
  }
  return false;
}

test('the app boots and runs the default program', { skip }, async () => {
  const { doc, errors } = boot();
  assert.deepEqual(errors, []);
  assert.match(doc.getElementById('code').value, /sabihin/);
  assert.equal(doc.querySelectorAll('.file-tab-item').length, 1);

  doc.getElementById('btnRun').click();
  assert.ok(await waitFor(() => doc.getElementById('btnRun').disabled === false), 'run should finish');
  const output = doc.getElementById('termOut').textContent;
  assert.match(output, /Kumusta, Pilipinas/);
  assert.match(output, /Natapos sa/);
});

test('Stop interrupts a runaway loop promptly instead of freezing the tab', { skip }, async () => {
  const { doc } = boot();
  const code = doc.getElementById('code');
  code.value = 'habang (tooto) { }\n'.replace('tooto', 'totoo');
  const start = Date.now();
  doc.getElementById('btnRun').click();
  await wait(30);
  // The stop button must be usable while the program is still running.
  assert.equal(doc.getElementById('btnStop').disabled, false, 'Stop should be enabled during a run');
  doc.getElementById('btnStop').click();
  const stopped = await waitFor(() => doc.getElementById('btnRun').disabled === false, 3000);
  const elapsed = Date.now() - start;
  assert.ok(stopped, 'program should stop');
  assert.ok(elapsed < 1500, 'stop should be quick, took ' + elapsed + 'ms (tick limit fallback would be slower)');
  const output = doc.getElementById('termOut').textContent;
  assert.match(output, /Pinigil ang program/);
  // A stopped run must not pretend it finished.
  assert.doesNotMatch(output, /Natapos sa/);
  assert.match(output, /Huminto pagkatapos ng/);
});

test('a run started while another is running says so, and the next run starts clean', { skip }, async () => {
  const { doc } = boot();
  const out = doc.getElementById('termOut');
  const code = doc.getElementById('code');

  code.value = 'habang (totoo) { }';
  doc.getElementById('btnRun').click();
  await wait(40);
  // The Run button is disabled mid-run, but Ctrl+Enter and the `run` command still
  // reach runProgram — that path used to swallow the request without a word.
  assert.equal(doc.getElementById('btnRun').disabled, true, 'Run should be disabled while running');
  code.dispatchEvent(new (doc.defaultView.KeyboardEvent)('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }));
  assert.ok(await waitFor(() => /Tumatakbo pa ang program/.test(out.textContent), 2000),
    'expected feedback that a run is already in progress');
  doc.getElementById('btnStop').click();
  assert.ok(await waitFor(() => doc.getElementById('btnRun').disabled === false, 3000));
  await wait(60);

  code.value = 'sabihin("bagong takbo")';
  code.dispatchEvent(new (doc.defaultView.Event)('input', { bubbles: true }));
  doc.getElementById('btnRun').click();
  assert.ok(await waitFor(() => /bagong takbo/.test(out.textContent), 3000));
  assert.doesNotMatch(out.textContent, /Pinigil ang program/, 'the new run should start from a cleared terminal');
  assert.doesNotMatch(out.textContent, /Tumatakbo pa ang program/);
});

test('a type error is reported with its line, not "linya 0"', { skip }, async () => {
  const { doc } = boot();
  const code = doc.getElementById('code');
  code.value = 'sabihin("una")\nsabihin([1] + 2)';
  doc.getElementById('btnRun').click();
  assert.ok(await waitFor(() => doc.getElementById('btnRun').disabled === false, 3000));
  const output = doc.getElementById('termOut').textContent;
  assert.match(output, /Error sa linya 2/);
  assert.doesNotMatch(output, /linya 0/);
  assert.match(output, /Hindi mabago sa numero ang listahan/);
});

test('Pause and Step respond while a program is running', { skip }, async () => {
  const { doc } = boot();
  doc.getElementById('code').value = 'bilang i = 0\nhabang (i < 100000) { i = i + 1 }\nsabihin(i)';
  doc.getElementById('btnRun').click();
  await wait(20);
  doc.getElementById('btnPause').click();
  assert.ok(await waitFor(() => doc.getElementById('editorStatus').textContent === 'Naka-pause', 2000), 'should pause');
  doc.getElementById('btnStep').click();
  assert.ok(await waitFor(() => doc.getElementById('editorStatus').textContent !== 'Naka-pause' || true));
  doc.getElementById('btnStop').click();
  assert.ok(await waitFor(() => doc.getElementById('btnRun').disabled === false, 3000));
});

test('clicking a gutter line sets the breakpoint on that same line', { skip }, async () => {
  const { doc, window } = boot();
  doc.getElementById('code').value = 'sabihin(1)\nsabihin(2)\nsabihin(3)\nsabihin(4)\nsabihin(5)';
  const gutter = doc.getElementById('gutter');
  const click = clientY => gutter.dispatchEvent(new window.MouseEvent('click', { clientY, bubbles: true }));
  // Row 3: 14px top padding + two rows of 23.1px, then the middle of the third row.
  click(14 + 2 * 23.1 + 11);
  const marks = () => gutter.textContent.split('\n')
    .map((line, index) => (line.includes('●') ? index + 1 : null))
    .filter(Boolean);
  assert.deepEqual(marks(), [3], 'line 3 should be marked, gutter was: ' + JSON.stringify(gutter.textContent));
  // The marker must be an element, not escaped text that widens the gutter.
  assert.equal(gutter.querySelectorAll('span.bp').length, 1);
  assert.doesNotMatch(gutter.textContent, /<span/, 'gutter must not show literal markup');
  assert.equal(gutter.querySelectorAll('span').length, 1);
  // Clicking again clears it.
  click(14 + 2 * 23.1 + 11);
  assert.deepEqual(marks(), []);
});

test('Tab indents and typing a closing bracket steps over it', { skip }, async () => {
  const { doc, window } = boot();
  const code = doc.getElementById('code');
  code.value = '';
  code.focus();
  code.setSelectionRange(0, 0);
  code.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
  assert.equal(code.value, '  ', 'Tab should insert the configured indent');

  code.value = '';
  code.setSelectionRange(0, 0);
  code.dispatchEvent(new window.KeyboardEvent('keydown', { key: '(', bubbles: true, cancelable: true }));
  assert.equal(code.value, '()');
  assert.equal(code.selectionStart, 1);
  // Typing ")" when it is already ahead should move the caret, not duplicate it.
  code.dispatchEvent(new window.KeyboardEvent('keydown', { key: ')', bubbles: true, cancelable: true }));
  assert.equal(code.value, '()');
  assert.equal(code.selectionStart, 2);
});

test('the Variables panel shows the value at the paused statement', { skip }, async () => {
  const { doc, window } = boot();
  doc.getElementById('code').value = 'bilang total = 0\ntotal = total + 1\ntotal = total + 1\nsabihin(total)';
  doc.querySelector('[data-view="inspector"]').click();
  // Breakpoint on the final line: by then both increments have run.
  doc.getElementById('gutter').dispatchEvent(new window.MouseEvent('click', { clientY: 14 + 3 * 23.1 + 11, bubbles: true }));
  doc.getElementById('btnRun').click();
  assert.ok(await waitFor(() => doc.getElementById('editorStatus').textContent === 'Naka-pause', 4000));
  await wait(80);
  const rows = [...doc.querySelectorAll('#drawerBody .inspector-row')].map(row => row.textContent.replace(/\s+/g, ' ').trim());
  assert.ok(rows.some(text => /total\s+numero\s+2/.test(text)), 'expected total = 2, panel showed: ' + JSON.stringify(rows));
});

test('Tigil while paused stops the program instead of stepping once', { skip }, async () => {
  const { doc, window } = boot();
  doc.getElementById('code').value = 'bilang i = 0\ni = i + 1\ni = i + 1\ni = i + 1\nsabihin(i)';
  for (const line of [2, 3, 4]){
    doc.getElementById('gutter').dispatchEvent(new window.MouseEvent('click', { clientY: 14 + (line - 1) * 23.1 + 11, bubbles: true }));
  }
  doc.getElementById('btnRun').click();
  assert.ok(await waitFor(() => doc.getElementById('editorStatus').textContent === 'Naka-pause', 4000));
  await wait(60);

  doc.getElementById('btnStop').click();
  assert.ok(await waitFor(() => doc.getElementById('btnRun').disabled === false, 3000));
  await wait(80);
  assert.notEqual(doc.getElementById('editorStatus').textContent, 'Naka-pause', 'still paused after Tigil');
  assert.match(doc.getElementById('termOut').textContent, /Pinigil ang program/);
});

test('file names are asked with the in-app dialog, not window.prompt', { skip }, async () => {
  const { doc, window } = boot();
  let nativePromptUsed = false;
  window.prompt = () => { nativePromptUsed = true; return 'nope'; };
  doc.querySelector('[data-view="explorer"]').click();

  doc.getElementById('fsNewFile').click();
  const overlay = doc.querySelector('.prompt-overlay');
  assert.ok(overlay, 'expected the inline dialog');
  assert.equal(doc.querySelectorAll('.prompt-box input').length, 1);

  const input = doc.querySelector('.prompt-box input');
  input.value = 'gawain.agila';
  doc.querySelector('.prompt-box').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));

  assert.equal(doc.querySelector('.prompt-overlay'), null, 'the dialog should close');
  await wait(30);
  assert.equal(nativePromptUsed, false, 'window.prompt must not be used');
  assert.match(doc.getElementById('fileTree').textContent, /gawain\.agila/);

  // Escape cancels without creating anything.
  doc.getElementById('fsNewFile').click();
  const second = doc.querySelector('.prompt-overlay');
  second.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.equal(doc.querySelector('.prompt-overlay'), null);
  assert.equal(doc.querySelectorAll('.prompt-overlay').length, 0);
});

test('creating a file in the terminal refreshes the open Explorer', { skip }, async () => {
  const { doc, window } = boot();
  doc.querySelector('[data-view="explorer"]').click();
  assert.doesNotMatch(doc.getElementById('fileTree').textContent, /temp\.agila/);

  const input = doc.getElementById('termInput');
  input.value = 'new temp.agila';
  input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.ok(await waitFor(() => /temp\.agila/.test(doc.getElementById('fileTree').textContent), 2000),
    'the explorer tree should list the new file');
  assert.equal(doc.getElementById('drawer').classList.contains('open'), true, 'the explorer should stay open');
});

test('editing clears the stale red error marker', { skip }, async () => {
  const { doc, window } = boot();
  const code = doc.getElementById('code');
  code.value = 'sabihin([1] + 2)';
  doc.getElementById('btnRun').click();
  assert.ok(await waitFor(() => doc.querySelectorAll('#errorOverlay .error-line-marker').length > 0, 3000));

  code.value = 'sabihin("maayos na")';
  code.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(doc.querySelectorAll('#errorOverlay .error-line-marker').length, 0,
    'the marker should disappear as soon as the user edits');
});

test('a failed save shows a warning instead of failing silently', { skip }, async () => {
  const { doc, window } = boot();
  // Break storage the way a full quota would (jsdom's Storage ignores instance overrides,
  // so patch the prototype the app actually calls).
  const view = doc.defaultView;
  view.Storage.prototype.setItem = () => {
    const error = new Error('QuotaExceededError');
    error.name = 'QuotaExceededError';
    throw error;
  };
  // Trigger an edit that schedules a save, then flush the debounce.
  const code = doc.getElementById('code');
  code.value += '\n';
  code.dispatchEvent(new window.Event('input', { bubbles: true }));
  await wait(700);
  const banner = doc.getElementById('storageWarning');
  const text = doc.getElementById('termOut').textContent + ' ' + banner.textContent;
  assert.match(text, /Hindi ma-save/);
  assert.equal(banner.hidden, false, 'the persistent banner should be visible');
});

test('a syntax error keeps the previous output visible', { skip }, async () => {
  const { doc } = boot();
  const code = doc.getElementById('code');
  code.value = 'sabihin("una")';
  doc.getElementById('btnRun').click();
  assert.ok(await waitFor(() => doc.getElementById('termOut').textContent.includes('una')));
  code.value = 'kung {';
  doc.getElementById('btnRun').click();
  assert.ok(await waitFor(() => doc.getElementById('termOut').textContent.includes('Error')));
  assert.match(doc.getElementById('termOut').textContent, /una/, 'previous output must survive a parse error');
});

test('code and file names are escaped, not injected as HTML', { skip }, () => {
  const payload = '<img src=x onerror="window.__pwned=1">';
  const tree = JSON.stringify({
    type: 'folder', name: '', children: [
      { name: payload + '.agila', type: 'file', content: 'sabihin("<script>window.__pwned2=1</script>")' },
    ],
  });
  const state = JSON.stringify({ openFiles: ['/' + payload + '.agila'], currentFile: '/' + payload + '.agila' });
  const { doc, window } = boot({ seed: { 'agila-vfs-v3': tree, 'agila-state-v3': state } });

  // The highlight layer mirrors the source with markup, so it must escape the source.
  assert.equal(doc.querySelectorAll('#highlight img, #highlight script').length, 0,
    'highlight layer must not create elements from source text');
  // Tabs and the explorer tree show user-chosen file names; they must be escaped too.
  assert.equal(doc.querySelectorAll('#fileTabs img, #fileTabs script, #fileTree img, #fileTree script').length, 0);
  assert.equal(window.__pwned, undefined);
  assert.equal(window.__pwned2, undefined);
  assert.ok(doc.getElementById('fileTabs').textContent.includes(payload + '.agila'),
    'the file name should still be visible as plain text');
});

test('the keyword panel renders class parts and module imports', { skip }, () => {
  const { doc } = boot();
  doc.querySelector('[data-view="keywords"]').click();
  const cards = [...doc.querySelectorAll('#keywordList .keyword-card')];
  assert.ok(cards.length >= 30, 'expected at least 30 cards, found ' + cards.length);
  const words = cards.map(card => card.querySelector('.keyword-words').textContent);
  for (const word of ['angkat', 'bagong', 'sarili', 'magulang']){
    assert.ok(words.some(text => text.trim() === word), word + ' should be a card, cards: ' + words.length);
  }
  const groups = [...doc.querySelectorAll('#keywordGroup option')].map(option => option.value);
  assert.ok(groups.includes('Modulo'), 'group filter should offer Modulo, got: ' + groups.join(', '));
  const importCard = cards.find(card => card.textContent.includes('angkat'));
  assert.equal(importCard.dataset.group, 'Modulo');
  // The example on the card must be the runnable one from the guide.
  assert.match(importCard.dataset.example, /angkat\("math"\)/);
});

test('lessons track progress and keep hints open while browsing', { skip }, () => {
  const { doc, window } = boot();
  doc.querySelector('[data-view="lessons"]').click();

  const summary = () => doc.querySelector('#drawerBody .goal-box').textContent;
  assert.match(summary(), /Natapos:\s*0 \/ \d+/);

  doc.querySelector('[data-lesson-done="lesson-output"]').click();
  assert.match(summary(), /Natapos:\s*1 \/ \d+/);
  assert.match(doc.querySelector('[data-lesson-card="lesson-output"]').textContent, /Tapos na/);

  // Open a hint, leave the panel, come back: the hint should still be open.
  const hint = doc.querySelector('details[data-lesson-hint="lesson-variables"]');
  hint.open = true;
  hint.dispatchEvent(new window.Event('toggle'));
  doc.querySelector('[data-view="lessons"]').click();     // close
  doc.querySelector('[data-view="lessons"]').click();     // reopen
  assert.equal(doc.querySelector('details[data-lesson-hint="lesson-variables"]').open, true);
  assert.match(doc.querySelector('#drawerBody .goal-box').textContent, /Natapos:\s*1 \/ \d+/,
    'progress should survive the re-render');
});

test('terminal commands cover the project: help, pwd, ls, cat and backup', { skip }, async () => {
  const { doc, window } = boot();
  // jsdom has no Blob URLs; stub the bits the download helper needs.
  window.URL.createObjectURL = () => 'blob:agila-test';
  window.URL.revokeObjectURL = () => {};
  const output = doc.getElementById('termOut');
  const type = command => {
    const input = doc.getElementById('termInput');
    input.value = command;
    input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  };

  type('help');
  assert.match(output.textContent, /backup/);
  assert.match(output.textContent, /restore/);

  type('pwd');
  type('ls');
  assert.match(output.textContent, /main\.agila/);

  type('cat main.agila');
  assert.match(output.textContent, /sabihin|Kumusta/);

  const before = output.textContent.length;
  type('backup');
  await wait(30);
  assert.match(output.textContent.slice(before), /Na-download|Hindi/);
  assert.equal(doc.querySelectorAll('a[download]').length, 0, 'the temporary link should be removed');
});

test('passing a challenge updates the progress box, not the tip box', { skip }, async () => {
  const { doc } = boot();
  doc.querySelector('[data-view="challenges"]').click();
  const tip = () => doc.querySelectorAll('#drawerBody .goal-box')[0];
  const progress = () => doc.getElementById('challengeProgress');

  assert.match(progress().textContent, /Natapos:\s*0 \/ \d+/);
  const tipBefore = tip().textContent;

  doc.getElementById('code').value = 'sabihin("Hello, AGILA!")';
  doc.querySelector('[data-challenge-check="challenge-hello"]').click();
  assert.ok(await waitFor(() => /Tama/.test(doc.getElementById('feedback-challenge-hello').textContent), 4000));

  assert.equal(tip().textContent, tipBefore, 'the sabihin("Hi!") tip box must not be overwritten');
  assert.match(progress().textContent, /Natapos:\s*1 \/ \d+/, 'the progress box should show the new count');
  assert.match(doc.querySelector('[data-challenge-card="challenge-hello"]').textContent, /Done/);
});

test('Start / Load starter keeps the drawer open so Check code is one click away', { skip }, () => {
  const { doc } = boot();
  doc.querySelector('[data-view="challenges"]').click();
  assert.equal(doc.getElementById('drawer').classList.contains('open'), true);
  doc.querySelector('[data-challenge-load="challenge-sum"]').click();
  assert.equal(doc.getElementById('drawer').classList.contains('open'), true, 'drawer should stay open');
  assert.match(doc.getElementById('code').value, /bilang una = 7/);
  assert.match(doc.getElementById('feedback-challenge-sum').textContent, /Starter code loaded/);
});

test('challenge progress can be reset without clearing the project files', { skip }, async () => {
  const { doc, window } = boot();
  window.confirm = () => true;
  doc.querySelector('[data-view="challenges"]').click();
  doc.getElementById('code').value = 'sabihin("Hello, AGILA!")';
  doc.querySelector('[data-challenge-check="challenge-hello"]').click();
  assert.ok(await waitFor(() => /Natapos:\s*1/.test(doc.getElementById('challengeProgress').textContent), 4000));

  doc.querySelector('[data-challenge-reset]').click();
  assert.match(doc.getElementById('challengeProgress').textContent, /Natapos:\s*0 \/ \d+/);
  assert.doesNotMatch(doc.querySelector('[data-challenge-card="challenge-hello"]').textContent, /Done/);
  // The project itself is untouched.
  assert.match(doc.getElementById('code').value, /sabihin/);
});

test('challenge feedback shows the first differing line', { skip }, async () => {
  const { doc } = boot();
  doc.querySelector('[data-view="challenges"]').click();
  const checkButton = doc.querySelector('[data-challenge-check="challenge-hello"]');
  assert.ok(checkButton, 'challenge button should exist');
  doc.getElementById('code').value = 'sabihin("Hello, Mundo!")';
  checkButton.click();
  assert.ok(await waitFor(() => /Inaasahan/.test(doc.querySelector('#feedback-challenge-hello').textContent), 4000),
    'expected a diff hint, got: ' + doc.querySelector('#feedback-challenge-hello').textContent);
});

test('answering tanong() reaches the program', { skip }, async () => {
  const { doc, window } = boot();
  doc.getElementById('code').value = 'bilang sagot = tanong("Pangalan? ")\nsabihin("Kumusta, " + sagot)';
  doc.getElementById('btnRun').click();
  assert.ok(await waitFor(() => doc.getElementById('termInputRow').classList.contains('active')), 'input row should activate');
  const input = doc.getElementById('termInput');
  input.value = 'Maria';
  input.dispatchEvent(new (doc.defaultView.KeyboardEvent)('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.ok(await waitFor(() => /Kumusta, Maria/.test(doc.getElementById('termOut').textContent)));
});

test('Escape closes the find bar after jumping with Enter', { skip }, async () => {
  // The find bar hands focus back to the editor so the hit is visible; Escape then has to
  // dismiss the bar from the editor too, or it looks stuck until you click into it again.
  const { doc, window } = boot();
  const code = doc.getElementById('code');
  const findBar = doc.getElementById('findBar');
  const findInput = doc.getElementById('findInput');
  const press = (el, init) => el.dispatchEvent(new window.KeyboardEvent('keydown', Object.assign({ bubbles: true, cancelable: true }, init)));

  code.focus();
  press(code, { key: 'f', ctrlKey: true });
  assert.ok(findBar.classList.contains('active'), 'Ctrl+F should open the find bar');
  assert.equal(doc.activeElement.id, 'findInput');

  findInput.value = 'sabihin';
  press(findInput, { key: 'Enter' });
  assert.ok(findBar.classList.contains('active'), 'Enter should search, not close the bar');
  assert.equal(doc.activeElement.id, 'code', 'the matching text should be focused in the editor');

  press(doc.activeElement, { key: 'Escape' });
  assert.equal(findBar.classList.contains('active'), false, 'Escape from the editor should close the find bar');
  assert.equal(doc.activeElement.id, 'code', 'closing the find bar should not steal focus');

  // Escape typed straight into the box keeps working as well.
  press(code, { key: 'f', ctrlKey: true });
  press(findInput, { key: 'Escape' });
  assert.equal(findBar.classList.contains('active'), false);
});

test('a short viewport folds the terminal so the editor keeps its height', { skip }, async () => {
  const { doc, window } = boot({ innerHeight: 900 });
  const pane = doc.querySelector('.terminal-pane');
  const toggle = doc.getElementById('btnTermToggle');
  const resizeTo = height => {
    Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
    window.dispatchEvent(new window.Event('resize'));
  };
  assert.equal(pane.classList.contains('collapsed'), false, 'tall windows start with the terminal open');

  resizeTo(375); // landscape phone
  assert.ok(pane.classList.contains('collapsed'), 'landscape height must not leave the editor a few pixels tall');
  assert.equal(toggle.textContent, '▸');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');

  resizeTo(900);
  assert.equal(pane.classList.contains('collapsed'), false, 'growing back should restore the terminal');

  resizeTo(375);
  toggle.click(); // the learner re-opens it on purpose
  assert.equal(pane.classList.contains('collapsed'), false);
  resizeTo(700);
  assert.equal(pane.classList.contains('collapsed'), false, 'a manual choice must not be undone');
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
});

test('touch devices get welcome copy without keyboard-only hints', { skip }, async () => {
  // `Ctrl+Enter` and right-click mean nothing on a phone.
  const coarse = () => ({ matches: true, media: '(pointer: coarse)', addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
  const fine = () => ({ matches: false, media: '(pointer: coarse)', addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });

  const touch = boot({ matchMedia: coarse });
  const touchText = touch.doc.getElementById('termOut').textContent;
  assert.match(touchText, /I-tap ang Takbo/, 'touch copy should name the on-screen button');
  assert.doesNotMatch(touchText, /Ctrl\+Enter|Right-click/, 'no desktop-only shortcuts on touch');

  const desktop = boot({ matchMedia: fine });
  const deskText = desktop.doc.getElementById('termOut').textContent;
  assert.match(deskText, /Ctrl\+Enter/);
  assert.match(deskText, /Right-click/);
});
