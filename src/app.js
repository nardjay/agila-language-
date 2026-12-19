/* ============================================================================
   TERMINAL
   ============================================================================ */
const elTermOut = document.getElementById('termOut');
const elTermInput = document.getElementById('termInput');
const elTermRow = document.getElementById('termInputRow');
const elTermPane = document.getElementById('terminalPane');
const elTermStat = document.getElementById('termStatus');
const elTermPrompt = document.getElementById('termPrompt');
let currentLine = null, pendingInput = null;
const inputHistory = [], commandHistory = []; let histIdx = -1;
let outputCapture = null;
/* Touch devices get different welcome copy: Ctrl+Enter and right-click mean nothing there. */
const COARSE_POINTER = typeof window.matchMedia === 'function'
  && !!window.matchMedia('(pointer: coarse)').matches;

/* The interpreter owns CTX; the terminal plugs its writer in here. */
CTX.onWrite = text => { if (outputCapture) outputCapture.push(text); termWrite(text); };

function termWrite(text, cls){
  const parts = String(text).split('\n');
  const ensureLine = () => {
    if (!currentLine){
      currentLine = document.createElement('div');
      currentLine.className = 'term-line';
      elTermOut.appendChild(currentLine);
    }
  };
  for (let i = 0; i < parts.length; i++){
    if (parts[i].length){
      ensureLine();
      if (cls){
        const segment = document.createElement('span');
        segment.className = cls;
        segment.textContent = parts[i];
        currentLine.appendChild(segment);
      } else currentLine.appendChild(document.createTextNode(parts[i]));
    }
    if (i < parts.length - 1){
      ensureLine();
      currentLine = null;
    }
  }
  while (elTermOut.childElementCount > 2500) elTermOut.removeChild(elTermOut.firstChild);
  elTermOut.scrollTop = elTermOut.scrollHeight;
}
function termClear(){ elTermOut.innerHTML = ''; currentLine = null; }
function termWriteErr(t){ termWrite(t + '\n', 'err'); }
function termWriteSys(t){ termWrite(t + '\n', 'sys'); }
function termWriteOk(t){ termWrite(t + '\n', 'ok'); }
function setTermStatus(text, cls){ elTermStat.textContent = text; elTermStat.className = 'term-status' + (cls ? ' ' + cls : ''); }

function showError(err){
  if (err instanceof ReturnSignal){ termWriteErr('Error: ang "ibalik" ay magagamit lang sa loob ng gawain.'); return; }
  if (err === BREAK_SIGNAL){ termWriteErr('Error: may "tigil" sa labas ng loop.'); return; }
  if (err === CONTINUE_SIGNAL){ termWriteErr('Error: may "ituloy" sa labas ng loop.'); return; }
  if (err && err.__thrown){ termWriteErr('Error: ' + fmt(err.value)); return; }
  if (err instanceof SulatError){
    const ln = err.line || 0;
    termWriteErr(`Error sa linya ${ln}${err.col ? ', kolum ' + err.col : ''}`);
    termWriteErr('  ' + err.message);
    if (ln > 0){
      const srcLine = (elCode.value.split('\n')[ln - 1] || '');
      if (srcLine.trim()){
        termWrite('  ' + srcLine + '\n', 'src');
        if (err.col > 0) termWrite('  ' + ' '.repeat(Math.max(0, err.col - 1)) + '^\n', 'err');
      }
    }
    showErrorLine(ln);
  } else if (err && err.stack){ termWriteErr('Error: ' + err.message); }
  else termWriteErr('Error: ' + String(err));
}
function submitTerminalInput(){
  const val = elTermInput.value;
  if (pendingInput){
    if (val !== '') inputHistory.push(val);
    histIdx = -1;
    pendingInput(val);
  } else runTerminalCommand(val);
}
function setTerminalInputMode(programPrompt = false){
  const asking = !!programPrompt;
  elTermRow.classList.toggle('active', asking);
  elTermPrompt.textContent = asking ? 'sagot ›' : 'agila ›';
  elTermInput.placeholder = '';
  elTermInput.setAttribute('aria-label', asking ? 'Sagot sa tanong ng programa' : 'AGILA terminal command');
}
function stripTerminalQuotes(path){
  let value = String(path || '').trim();
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1,-1);
  return value;
}
function normalizeTerminalPath(path){ return resolvePath(stripTerminalQuotes(path)); }
function listTerminalFolder(path){
  const folder = VFS.find(path);
  if (!folder || folder.type !== 'folder') return false;
  termWriteSys(path + (path.endsWith('/') ? '' : '/') );
  if (!folder.children.length){ termWriteSys('(walang laman)'); return true; }
  for (const child of folder.children){
    termWrite((child.type === 'folder' ? '📁 ' + child.name + '/' : '📄 ' + child.name) + '\n', child.type === 'folder' ? 'sys' : undefined);
  }
  return true;
}
function runTerminalCommand(raw){
  const command = String(raw || '').trim();
  if (!command) return;
  commandHistory.push(command);
  histIdx = -1;
  elTermInput.value = '';
  const match = command.match(/^(\S+)(?:\s+(.+))?$/);
  const name = (match?.[1] || '').toLowerCase();
  const arg = (match?.[2] || '').trim();
  if (name === 'clear' || name === 'cls' || name === 'linisin'){
    termClear(); termWriteSys('Nalinis ang terminal.'); return;
  }
  if (name === 'run' || name === 'takbo'){
    if (arg){
      const path = normalizeTerminalPath(arg);
      if (!path || VFS.find(path)?.type !== 'file'){
        termWrite('agila › ' + command + '\n', 'in-prompt'); termWriteErr('Hindi makita ang file. Gamitin ang ls para makita ang mga file.'); return;
      }
      openFile(path);
    }
    runProgram({ terminalCommand: command }); return;
  }
  termWrite('agila › ' + command + '\n', 'in-prompt');
  if (name === 'check' || name === 'suriin'){
    let source = elCode.value, checkedPath = state.currentFile || '/main.agila';
    if (arg){
      const path = normalizeTerminalPath(arg);
      if (!path || VFS.find(path)?.type !== 'file'){
        termWriteErr('Hindi makita ang file. Gamitin ang ls para makita ang mga file.'); return;
      }
      checkedPath = path; source = VFS.read(path);
    }
    try {
      new Parser(tokenize(source)).parseProgram();
      const lines = source.split('\n').length;
      termWriteOk(`Syntax ayos — ${checkedPath}, ${lines} linya. I-type ang run para patakbuhin.`);
      setTermStatus('Syntax ayos', '');
    } catch (err){
      if (checkedPath === state.currentFile) showError(err);
      else {
        const line = err?.line || 0;
        termWriteErr(`Error sa ${checkedPath}${line ? ', linya ' + line : ''}${err?.col ? ', kolum ' + err.col : ''}`);
        termWriteErr(err?.message || String(err));
        if (line) termWrite('  ' + (source.split('\n')[line - 1] || '') + '\n', 'src');
      }
      setTermStatus('May error', 'err');
    }
    return;
  }
  if (name === 'help' || name === '?'){
    termWriteOk('COMMANDS');
    termWriteSys('run [file]       patakbuhin ang code');
    termWriteSys('check [file]     syntax lang');
    termWriteSys('ls [folder]      ilista ang files');
    termWriteSys('open <file>      buksan sa tab');
    termWriteSys('cat <file>       ipakita ang laman');
    termWriteSys('new <file>       gumawa ng file');
    termWriteSys('save [name]      i-download ang kasalukuyang file');
    termWriteSys('load             mag-import bilang bagong tab');
    termWriteSys('export / copy    i-download / kopyahin ang output');
    termWriteSys('backup           i-download ang buong project (JSON)');
    termWriteSys('restore          mag-import ng project backup');
    termWriteSys('clear / stop     linisin / ihinto ang program');
    termWriteSys('history          mga huling command');
    termWriteSys('pwd / file       folder / kasalukuyang file');
    termWriteSys('Tab completion: i-on o i-off sa Settings.');
    return;
  }
  if (name === 'file'){
    termWriteOk('Kasalukuyang file: ' + (state.currentFile || '/main.agila')); return;
  }
  if (name === 'pwd'){
    const current = state.currentFile || '/main.agila';
    termWriteOk(current.slice(0, Math.max(1, current.lastIndexOf('/'))) || '/'); return;
  }
  if (name === 'ls' || name === 'dir'){
    const current = state.currentFile || '/main.agila';
    const defaultDir = current.slice(0, current.lastIndexOf('/')) || '/';
    const lsArg = stripTerminalQuotes(arg);
    const path = lsArg ? (VFS.find(lsArg) ? lsArg : VFS.find('/' + lsArg) ? '/' + lsArg : null) : defaultDir;
    if (!path || !listTerminalFolder(path)) termWriteErr('Hindi makita ang folder na iyon.');
    return;
  }
  if (name === 'open' || name === 'edit'){
    const path = normalizeTerminalPath(arg);
    if (!path || VFS.find(path)?.type !== 'file'){ termWriteErr('Hindi makita ang file. Gamitin ang ls para makita ang mga file.'); return; }
    openFile(path); termWriteOk('Binuksan sa editor: ' + path); return;
  }
  if (name === 'cat' || name === 'type'){
    const path = normalizeTerminalPath(arg);
    if (!path || VFS.find(path)?.type !== 'file'){ termWriteErr('Hindi makita ang file.'); return; }
    termWrite(VFS.read(path) + '\n'); return;
  }
  if (name === 'new' || name === 'touch'){
    if (!arg){ termWriteErr('Gamit: new /folder/pangalan.agila'); return; }
    const newArg = stripTerminalQuotes(arg);
    let path = newArg.startsWith('/') ? newArg : '/' + newArg;
    if (!/\.agila$/i.test(path)) path += '.agila';
    if (!VFS.createFile(path, '')){ termWriteErr('Hindi nagawa ang file. Tiyaking existing ang folder at wala pang kaparehong pangalan.'); return; }
    openFile(path); saveState();
    if (currentView === 'explorer') renderExplorer();
    termWriteOk('Nagawa at binuksan: ' + path); return;
  }
  if (name === 'save'){
    if (state.currentFile) VFS.write(state.currentFile, elCode.value);
    saveState();
    const requested = stripTerminalQuotes(arg);
    const filename = requested ? (/\.agila$/i.test(VFS.basename(requested)) ? VFS.basename(requested) : VFS.basename(requested) + '.agila') : VFS.basename(state.currentFile || 'main.agila');
    downloadTextFile(elCode.value, filename, 'text/plain;charset=utf-8');
    termWriteOk('Na-download sa device: ' + filename); return;
  }
  if (name === 'load'){
    loadDeviceFile(); return;
  }
  if (name === 'export'){
    exportTerminal(); return;
  }
  if (name === 'copy'){
    copyTerminalOutput(); return;
  }
  if (name === 'backup'){
    exportProject(); return;
  }
  if (name === 'restore'){
    importProject(); return;
  }
  if (name === 'history'){
    if (!commandHistory.length){ termWriteSys('Wala pang command history.'); return; }
    commandHistory.slice(-20).forEach((item, i) => termWrite(`${i + 1}. ${item}\n`, 'src'));
    return;
  }
  if (name === 'stop' || name === 'ihinto'){
    if (!RUNNING){ termWriteSys('Walang programang tumatakbo ngayon.'); return; }
    RUNCTX.stop = true; paused = false;
    if (pendingInput) pendingInput('');
    if (pausedResolve){ const resume = pausedResolve; pausedResolve = null; resume(); }
    updateDebugButtons(); termWriteOk('Ihihinto ang programa…'); return;
  }
  termWriteErr(`Hindi kilalang command: ${command}. I-type ang help para makita ang mga command.`);
}
function requestInput(promptText){
  return new Promise(resolve => {
    if (promptText) termWrite(promptText, 'in-prompt');
    setTerminalInputMode(true);
    elTermInput.value = ''; elTermInput.focus(); histIdx = -1;
    pendingInput = (val) => {
      termWrite(val + '\n', 'in-value');
      pendingInput = null;
      setTerminalInputMode(false);
      resolve(val);
    };
  });
}
const TERMINAL_COMMAND_NAMES = ['run','check','ls','open','cat','new','save','load','export','copy','backup','restore','clear','stop','file','pwd','history','help'];
function collectProjectPaths(node=VFS.tree, prefix=''){
  const out = [];
  for (const child of (node?.children || [])){
    const path = prefix + '/' + child.name;
    if (child.type === 'folder'){
      out.push({path:path+'/',type:'folder'});
      out.push(...collectProjectPaths(child,path));
    } else out.push({path,type:'file'});
  }
  return out;
}
function completeTerminalInput(){
  const line = elTermInput.value;
  const first = line.match(/^(\s*)(\S+)(.*)$/);
  if (!first){ termWriteSys('Walang command na ma-complete.'); return; }
  const [, leading, firstWord, afterWord] = first;
  const hasArgs = /\s/.test(afterWord);
  if (!hasArgs){
    const matches = TERMINAL_COMMAND_NAMES.filter(name => name.startsWith(firstWord.toLowerCase()));
    completeFromCandidates(matches, leading.length, firstWord.length, true);
    return;
  }
  const command = firstWord.toLowerCase();
  if (!['run','check','ls','open','cat','new'].includes(command)) return;
  const separator = afterWord.match(/^\s+/)?.[0] || '';
  const argStart = leading.length + firstWord.length + separator.length;
  const rawArg = line.slice(argStart);
  const quoteChar = rawArg.startsWith('"') || rawArg.startsWith("'") ? rawArg[0] : '';
  let tokenStart, typed;
  if (quoteChar){
    tokenStart = argStart + 1;
    typed = rawArg.slice(1).replace(new RegExp(quoteChar.replace(/[.*+?^${}()|[\]\\]/g,'\\$&') + '.*$'), '');
  } else {
    tokenStart = /\s/.test(rawArg) ? argStart + rawArg.lastIndexOf(' ') + 1 : argStart;
    typed = rawArg.slice(tokenStart - argStart);
  }
  const wantFolders = command === 'ls' || command === 'new';
  const pathItems = collectProjectPaths().filter(item => wantFolders ? item.type === 'folder' : item.type === 'file');
  const needle = typed;
  const matches = pathItems.map(item => item.path).filter(path => {
    const relative = path.replace(/^\//,'');
    const base = path.split('/').filter(Boolean).pop();
    return path.toLowerCase().startsWith(needle.toLowerCase()) || relative.toLowerCase().startsWith(needle.toLowerCase()) || base.toLowerCase().startsWith(needle.toLowerCase());
  }).sort();
  completeFromCandidates(matches, tokenStart, typed.length, false, quoteChar);
}
function completeFromCandidates(matches, start, length, commandMode, quoteChar=''){
  if (!matches.length){ termWriteSys('Walang Tab autocomplete na tugma.'); return; }
  const before = elTermInput.value;
  let candidate = matches[0];
  if (matches.length > 1){
    let common = candidate;
    for (const item of matches.slice(1)) while (common && !item.startsWith(common)) common = common.slice(0,-1);
    if (common.length > length) candidate = common;
    else {
      termWriteSys('Mga tugma:');
      matches.slice(0,12).forEach(item => termWriteSys('  ' + (quoteChar || /\s/.test(item) ? '"' + item + '"' : item)));
      if (matches.length > 12) termWriteSys(`  at ${matches.length - 12} pa…`);
      return;
    }
  }
  const isDir = !commandMode && candidate.endsWith('/');
  const isComplete = matches.includes(candidate);
  const shouldQuote = !commandMode && /\s/.test(candidate) && !quoteChar;
  const prefix = shouldQuote ? '"' : '';
  const suffix = isDir ? '' : (quoteChar || (shouldQuote ? '"' : '')) + (isComplete ? ' ' : '');
  elTermInput.value = before.slice(0,start) + prefix + candidate + suffix;
  elTermInput.setSelectionRange(elTermInput.value.length, elTermInput.value.length);
}
elTermInput.addEventListener('keydown', (e) => {
  if (e.key === 'Tab' && state.tabAutocomplete && !pendingInput){ e.preventDefault(); completeTerminalInput(); return; }
  if (e.key === 'Enter'){
    e.preventDefault(); submitTerminalInput(); return;
  }
  const history = pendingInput ? inputHistory : commandHistory;
  if (e.key === 'ArrowUp'){
    e.preventDefault();
    if (histIdx < history.length - 1){ histIdx++; elTermInput.value = history[history.length - 1 - histIdx]; }
    return;
  }
  if (e.key === 'ArrowDown'){
    e.preventDefault();
    if (histIdx > 0){ histIdx--; elTermInput.value = history[history.length - 1 - histIdx]; }
    else { histIdx = -1; elTermInput.value = ''; }
    return;
  }
  if (e.key === 'Escape' && pendingInput){ histIdx = -1; pendingInput(''); }
});

/* ============================================================================
   EDITOR
   ============================================================================ */
const elCode = document.getElementById('code');
const elHighlight = document.getElementById('highlight');
const elGutter = document.getElementById('gutter');
const elStatus = document.getElementById('editorStatus');
const elErrorOverlay = document.getElementById('errorOverlay');
const elAutocomplete = document.getElementById('autocomplete');
const elCodeArea = document.getElementById('codeArea');
const elFileTabs = document.getElementById('fileTabs');
function renderFileTabs(){
  if (!Array.isArray(state.openFiles)) state.openFiles = [];
  state.openFiles = [...new Set(state.openFiles.filter(path => typeof path === 'string'))].filter(path => VFS.find(path)?.type === 'file');
  if (state.currentFile && VFS.find(state.currentFile)?.type === 'file' && !state.openFiles.includes(state.currentFile)) state.openFiles.push(state.currentFile);
  if (!state.openFiles.length && VFS.find('/main.agila')) state.openFiles = ['/main.agila'];
  elFileTabs.innerHTML = state.openFiles.map(path => {
    const name = VFS.basename(path), active = path === state.currentFile;
    return `<div class="file-tab-item ${active?'active':''}" role="presentation">
      <button class="file-tab-open" type="button" role="tab" aria-selected="${active}" title="${esc(path)}" data-tab-open="${esc(path)}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/></svg><span>${esc(name)}</span>
      </button>
      <button class="file-tab-close" type="button" title="Isara ${esc(name)}" aria-label="Isara ang ${esc(path)}" data-tab-close="${esc(path)}">×</button>
    </div>`;
  }).join('');
}
function closeFileTab(path){
  if (!Array.isArray(state.openFiles)) state.openFiles = [];
  if (path === state.currentFile) VFS.write(path, elCode.value);
  state.openFiles = state.openFiles.filter(item => item !== path);
  if (!state.openFiles.length){
    if (!VFS.find('/main.agila')) VFS.createFile('/main.agila', DEFAULT_CODE);
    state.openFiles = ['/main.agila'];
  }
  if (state.currentFile === path){
    const next = state.openFiles[state.openFiles.length - 1];
    state.currentFile = null;
    openFile(next);
  } else renderFileTabs();
  saveState();
}
elFileTabs.addEventListener('click', e => {
  const close = e.target.closest('[data-tab-close]');
  if (close){ e.stopPropagation(); closeFileTab(close.dataset.tabClose); return; }
  const tab = e.target.closest('[data-tab-open]');
  if (tab) openFile(tab.dataset.tabOpen);
});

const HL_RE = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/)|(f?"(?:\\.|[^"\\])*"|f?'(?:\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_\u00C0-\u024F][A-Za-z0-9_\u00C0-\u024F]*)/g;
function highlight(src){
  let out = '', last = 0, m;
  HL_RE.lastIndex = 0;
  while ((m = HL_RE.exec(src)) !== null){
    out += esc(src.slice(last, m.index));
    if (m[1]) out += `<span class="t-com">${esc(m[1])}</span>`;
    else if (m[2]) out += `<span class="t-str">${esc(m[2])}</span>`;
    else if (m[3]) out += `<span class="t-num">${esc(m[3])}</span>`;
    else if (m[4]){
      const w = m[4];
      if (KEYWORDS.has(w)) out += `<span class="t-kw">${esc(w)}</span>`;
      else if (BUILTIN_NAMES.has(w)) out += `<span class="t-bi">${esc(w)}</span>`;
      else out += esc(w);
    }
    last = HL_RE.lastIndex;
  }
  out += esc(src.slice(last));
  return out;
}
let breakpoints = new Set();
function updateGutter(src){
  const lines = src.split('\n').length;
  let html = '';
  for (let i = 1; i <= lines; i++){
    if (breakpoints.has(i)) html += '<span class="bp">●</span>\n';
    else html += i + '\n';
  }
  // Markup, not text: textContent showed the literal <span> and widened the gutter.
  // The only dynamic part is the line number, so there is nothing to escape.
  elGutter.innerHTML = html;
}
function refreshEditor(){
  const src = elCode.value;
  elHighlight.innerHTML = highlight(src) + '\n';
  updateGutter(src);
  syncScroll();
}
function syncScroll(){
  elHighlight.scrollTop = elCode.scrollTop;
  elHighlight.scrollLeft = elCode.scrollLeft;
  elGutter.scrollTop = elCode.scrollTop;
}
elCode.addEventListener('scroll', syncScroll);
elCode.addEventListener('input', () => {
  refreshEditor();
  // The red marker from the previous run is stale the moment the code changes.
  clearErrorOverlay();
  if (state.currentFile) VFS.write(state.currentFile, elCode.value);
  scheduleSave();
  if (state.autoRun) scheduleAutoRun();
  runLiveCheck();
  maybeShowAutocomplete();
});
elCode.addEventListener('blur', () => { hideAutocomplete(); });
elCode.addEventListener('keydown', (e) => {
  if (elAutocomplete.classList.contains('active')){
    if (e.key === 'ArrowDown'){ e.preventDefault(); moveAutocomplete(1); return; }
    if (e.key === 'ArrowUp'){ e.preventDefault(); moveAutocomplete(-1); return; }
    if (e.key === 'Enter' || e.key === 'Tab'){ e.preventDefault(); acceptAutocomplete(); return; }
    if (e.key === 'Escape'){ e.preventDefault(); hideAutocomplete(); return; }
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter'){ e.preventDefault(); runProgram(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key === 'f'){ e.preventDefault(); openFind(); return; }
  if (e.key === 'Escape' && !e.altKey && !e.ctrlKey && !e.metaKey){
    // The find bar hands focus back to the editor after each jump, so Escape here has to
    // dismiss it as well; otherwise the bar looks stuck until you click into it again.
    if (elFindBar.classList.contains('active')){ e.preventDefault(); closeFind(); return; }
    // Let keyboard users leave the editor instead of trapping Tab forever.
    hideAutocomplete();
    elCode.blur();
    return;
  }
  if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey){
    e.preventDefault();
    const s = elCode.selectionStart, en = elCode.selectionEnd;
    const ind = ' '.repeat(state.tabSize);
    if (e.shiftKey){
      // Outdent: remove up to tabSize spaces before the cursor on this line.
      const lineStart = elCode.value.lastIndexOf('\n', s - 1) + 1;
      const prefix = elCode.value.slice(lineStart, s);
      const remove = Math.min(state.tabSize, (prefix.match(/ +$/) || [''])[0].length);
      if (remove) replaceEditorRange(s - remove, s, '');
      return;
    }
    replaceEditorRange(s, en, ind);
    return;
  }
  if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey){
    const s = elCode.selectionStart;
    const before = elCode.value.slice(0, s);
    const lineStart = before.lastIndexOf('\n') + 1;
    const lineText = before.slice(lineStart);
    let indent = (lineText.match(/^[ \t]*/) || [''])[0];
    if (/[{(]\s*$/.test(before)) indent += ' '.repeat(state.tabSize);
    e.preventDefault();
    replaceEditorRange(s, elCode.selectionEnd, '\n' + indent);
    return;
  }
  const pairs = { '(':')', '[':']', '{':'}', '"':'"', "'":"'" };
  const closers = { ')':'(', ']':'[', '}':'{', '"':'"', "'":"'" };
  // Typing a closing character that is already there should step over it, not double it.
  if (closers[e.key] && elCode.selectionStart === elCode.selectionEnd &&
      elCode.value[elCode.selectionStart] === e.key){
    e.preventDefault();
    const caret = elCode.selectionStart + 1;
    elCode.setSelectionRange(caret, caret);
    return;
  }
  if (pairs[e.key] && elCode.selectionStart === elCode.selectionEnd){
    const s = elCode.selectionStart;
    e.preventDefault();
    replaceEditorRange(s, s, e.key + pairs[e.key]);
    elCode.setSelectionRange(s + 1, s + 1);
    return;
  }
});
elGutter.addEventListener('click', (e) => {
  const lines = elCode.value.split('\n').length;
  const { lineHeight, padTop } = editorMetrics();
  // The first text row starts padTop pixels below the gutter's top edge.
  const y = e.clientY - elGutter.getBoundingClientRect().top + elGutter.scrollTop - padTop;
  const line = Math.floor(y / lineHeight) + 1;
  if (line >= 1 && line <= lines){
    if (breakpoints.has(line)) breakpoints.delete(line);
    else breakpoints.add(line);
    updateGutter(elCode.value);
  }
});

function setStatus(text, cls){ elStatus.textContent = text; elStatus.className = cls || ''; }

/* Inline dialog for the few places that need a name from the user. Native prompt()
   blocks mobile keyboards, cannot be styled and is unavailable in some embedded
   browsers, so the app asks with its own small form. Resolves to the text or null. */
let promptResolve = null;
function askText(options = {}){
  const title = options.title || '';
  const value = options.value || '';
  const placeholder = options.placeholder || '';
  if (promptResolve){ const previous = promptResolve; promptResolve = null; previous(null); }
  return new Promise(resolve => {
    promptResolve = resolve;
    const overlay = document.createElement('div');
    overlay.className = 'prompt-overlay';
    const box = document.createElement('form');
    box.className = 'prompt-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    const label = document.createElement('label');
    label.className = 'prompt-title';
    label.textContent = title;
    label.setAttribute('for', 'promptInput');
    const input = document.createElement('input');
    input.id = 'promptInput';
    input.className = 'prompt-input';
    input.type = 'text';
    input.value = value;
    input.placeholder = placeholder;
    input.autocomplete = 'off';
    input.spellcheck = false;
    const actions = document.createElement('div');
    actions.className = 'prompt-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn prompt-cancel';
    cancel.textContent = 'Kanselahin';
    const ok = document.createElement('button');
    ok.type = 'submit';
    ok.className = 'btn btn-run prompt-ok';
    ok.textContent = 'OK';
    actions.append(cancel, ok);
    box.append(label, input, actions);
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const finish = result => {
      overlay.remove();
      promptResolve = null;
      resolve(result);
    };
    box.addEventListener('submit', (e) => { e.preventDefault(); finish(input.value.trim() || null); });
    cancel.addEventListener('click', () => finish(null));
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) finish(null); });
    overlay.addEventListener('keydown', (e) => {
      if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); finish(null); }
    });
    input.focus();
    input.select();
  });
}

/* Rows are laid out inside the code padding, so overlays and the gutter must account for it. */
function editorMetrics(){
  const style = getComputedStyle(elCode);
  const lineHeight = parseFloat(style.lineHeight) || (parseFloat(style.fontSize) || 14) * 1.65;
  const padTop = parseFloat(style.paddingTop) || 0;
  return { lineHeight, padTop };
}
function showErrorLine(line){
  elErrorOverlay.innerHTML = '';
  if (!line) return;
  const { lineHeight, padTop } = editorMetrics();
  const div = document.createElement('div');
  div.className = 'error-line-marker';
  div.style.top = ((line - 1) * lineHeight + padTop) + 'px';
  div.style.height = lineHeight + 'px';
  elErrorOverlay.appendChild(div);
  if ((line - 1) * lineHeight < elCode.scrollTop || (line - 1) * lineHeight > elCode.scrollTop + elCode.clientHeight - lineHeight){
    elCode.scrollTop = Math.max(0, (line - 1) * lineHeight - elCode.clientHeight / 3);
    syncScroll();
  }
}
function showCurrentLine(line){
  elErrorOverlay.querySelectorAll('.current-line-marker').forEach(el => el.remove());
  if (!line) return;
  const { lineHeight: lh, padTop } = editorMetrics();
  const div = document.createElement('div');
  div.className = 'current-line-marker';
  div.style.top = ((line - 1) * lh + padTop) + 'px';
  div.style.height = lh + 'px';
  elErrorOverlay.appendChild(div);
  const top = (line - 1) * lh;
  if (top < elCode.scrollTop || top > elCode.scrollTop + elCode.clientHeight - lh * 2){
    elCode.scrollTop = top - elCode.clientHeight / 3;
    syncScroll();
  }
}
function clearErrorOverlay(){ elErrorOverlay.innerHTML = ''; }

let liveCheckTimer = null;
function runLiveCheck(){
  clearTimeout(liveCheckTimer);
  liveCheckTimer = setTimeout(() => {
    try { new Parser(tokenize(elCode.value)).parseProgram(); clearErrorOverlay(); }
    catch (e){ if (e instanceof SulatError && e.line) showErrorLine(e.line); }
  }, 600);
}

/* Autocomplete */
let acItems = []; let acSelected = 0;
function getCurrentWord(){
  const pos = elCode.selectionStart;
  const before = elCode.value.slice(0, pos);
  const match = before.match(/[A-Za-z_\u00C0-\u024F][A-Za-z0-9_\u00C0-\u024F]*$/);
  return match ? match[0] : '';
}
function getCompletions(prefix){
  const items = [];
  for (const kw of KEYWORDS) if (kw.startsWith(prefix)) items.push({ text: kw, type:'kw' });
  for (const bi of BUILTIN_NAMES) if (bi.startsWith(prefix)) items.push({ text: bi, type:'bi' });
  if (currentPauseEnv && currentPauseEnv.vars){
    for (const [k] of currentPauseEnv.vars) if (k.startsWith(prefix) && k !== prefix) items.push({ text: k, type:'va' });
  }
  return items.slice(0, 12);
}
function maybeShowAutocomplete(){
  const word = getCurrentWord();
  if (word.length < 1){ hideAutocomplete(); return; }
  const items = getCompletions(word);
  if (!items.length){ hideAutocomplete(); return; }
  acItems = items; acSelected = 0;
  renderAutocomplete();
  positionAutocomplete();
  elAutocomplete.classList.add('active');
}
function renderAutocomplete(){
  elAutocomplete.innerHTML = acItems.map((it, i) =>
    `<div class="ac-item ${i === acSelected ? 'selected' : ''}" data-idx="${i}">
      <span class="ac-type ${it.type}">${it.type === 'kw' ? 'keyword' : it.type === 'bi' ? 'builtin' : 'variable'}</span>
      <span>${esc(it.text)}</span>
    </div>`).join('');
  elAutocomplete.querySelectorAll('.ac-item').forEach(el => {
    el.addEventListener('click', () => { acSelected = Number(el.dataset.idx); acceptAutocomplete(); });
  });
}
function positionAutocomplete(){
  const pos = elCode.selectionStart;
  const coords = getCaretCoordinates(elCode, pos);
  elAutocomplete.style.left = (coords.left + 18) + 'px';
  elAutocomplete.style.top = (coords.top + 18 + 22) + 'px';
}
function moveAutocomplete(dir){
  acSelected = (acSelected + dir + acItems.length) % acItems.length;
  renderAutocomplete();
}
function acceptAutocomplete(){
  if (!acItems.length) return;
  const word = getCurrentWord();
  const item = acItems[acSelected];
  const pos = elCode.selectionStart;
  hideAutocomplete();
  replaceEditorRange(pos - word.length, pos, item.text);
}
function hideAutocomplete(){ elAutocomplete.classList.remove('active'); acItems = []; }

/* Replace a range while keeping the browser's undo stack intact.
   Assigning textarea.value directly (the old approach) wiped Ctrl+Z history. */
function replaceEditorRange(start, end, text){
  const next = elCode.value.slice(0, start) + text + elCode.value.slice(end);
  elCode.focus();
  elCode.setSelectionRange(start, end);
  let done = false;
  try {
    if (typeof document.execCommand === 'function' && document.execCommand('insertText', false, text)) done = true;
  } catch { done = false; }
  if (!done || elCode.value !== next){
    elCode.value = next;
  }
  elCode.setSelectionRange(start + text.length, start + text.length);
  refreshEditor();
  clearErrorOverlay();
  if (state.currentFile) VFS.write(state.currentFile, elCode.value);
  scheduleSave();
  runLiveCheck();
  return true;
}
function afterEditorEdit(){ refreshEditor(); clearErrorOverlay(); if (state.currentFile) VFS.write(state.currentFile, elCode.value); scheduleSave(); runLiveCheck(); }

function getCaretCoordinates(textarea, position){
  const div = document.createElement('div');
  const style = getComputedStyle(textarea);
  const props = ['boxSizing','width','height','overflowX','overflowY','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','paddingTop','paddingRight','paddingBottom','paddingLeft','fontStyle','fontVariant','fontWeight','fontStretch','fontSize','lineHeight','fontFamily','textAlign','textTransform','textIndent','textDecoration','letterSpacing','wordSpacing','tabSize'];
  div.style.position = 'absolute'; div.style.visibility = 'hidden'; div.style.whiteSpace = 'pre-wrap'; div.style.wordWrap = 'break-word';
  for (const p of props) div.style[p] = style[p];
  div.textContent = textarea.value.substring(0, position);
  const span = document.createElement('span');
  span.textContent = textarea.value.substring(position) || '.';
  div.appendChild(span);
  document.body.appendChild(div);
  const rect = span.getBoundingClientRect();
  const taRect = textarea.getBoundingClientRect();
  const result = { left: rect.left - taRect.left, top: rect.top - taRect.top };
  document.body.removeChild(div);
  return result;
}

/* Find & Replace */
const elFindBar = document.getElementById('findBar');
const elFindInput = document.getElementById('findInput');
const elReplaceInput = document.getElementById('replaceInput');
function openFind(){ elFindBar.classList.add('active'); elFindInput.focus(); elFindInput.select(); }
function closeFind(){ elFindBar.classList.remove('active'); elCode.focus(); }
function findNext(){
  const q = elFindInput.value; if (!q) return;
  const start = elCode.selectionEnd;
  let idx = elCode.value.indexOf(q, start);
  if (idx < 0) idx = elCode.value.indexOf(q);
  if (idx >= 0){ elCode.selectionStart = idx; elCode.selectionEnd = idx + q.length; elCode.focus(); }
}
function findPrev(){
  const q = elFindInput.value; if (!q) return;
  const start = elCode.selectionStart;
  let idx = elCode.value.lastIndexOf(q, start - 1);
  if (idx < 0) idx = elCode.value.lastIndexOf(q);
  if (idx >= 0){ elCode.selectionStart = idx; elCode.selectionEnd = idx + q.length; elCode.focus(); }
}
function replaceOne(){
  const q = elFindInput.value, r = elReplaceInput.value;
  if (!q) return;
  const sel = elCode.value.slice(elCode.selectionStart, elCode.selectionEnd);
  if (sel === q){
    replaceEditorRange(elCode.selectionStart, elCode.selectionEnd, r);
    saveState();
  }
  findNext();
}
function replaceAll(){
  const q = elFindInput.value, r = elReplaceInput.value;
  if (!q) return;
  const count = elCode.value.split(q).length - 1;
  if (!count) return;
  replaceEditorRange(0, elCode.value.length, elCode.value.split(q).join(r));
  saveState();
  termWriteOk(`Napalitan: ${count} na paglitaw`);
}
document.getElementById('findNext').addEventListener('click', findNext);
document.getElementById('findPrev').addEventListener('click', findPrev);
document.getElementById('replaceBtn').addEventListener('click', replaceOne);
document.getElementById('replaceAllBtn').addEventListener('click', replaceAll);
document.getElementById('findClose').addEventListener('click', closeFind);
elFindInput.addEventListener('keydown', (e) => { if (e.key === 'Enter'){ e.preventDefault(); findNext(); } if (e.key === 'Escape') closeFind(); });
elReplaceInput.addEventListener('keydown', (e) => { if (e.key === 'Enter'){ e.preventDefault(); replaceOne(); } if (e.key === 'Escape') closeFind(); });

/* ============================================================================
   STATE
   ============================================================================ */
const DEFAULT_CODE = `// AGILA — Programming sa Filipino
// Subukan ang mga features!

sabihin("Kumusta, {}!", "Pilipinas")

bilang pangalan = "Juan"
sabihin("Hi, {}! Edad mo ay {}.", pangalan, 25)

bilang x = 10
sabihin(f"Ang x ay {x}, doble ay {x * 2}")

bilang math = angkat("math")
sabihin("Pi: " + math.pi)
sabihin("Square root ng 144: " + math.ugat(144))
`;

const STORAGE_KEY = 'agila-state-v3';
const VFS_KEY = 'agila-vfs-v3';
const SLOTS_KEY = 'agila-slots-v3';
const VFS_BACKUP_KEY = 'agila-vfs-v3-backup';
/* Older releases stored the project under different keys; read them once and migrate. */
const STORAGE_PAIRS = [
  [STORAGE_KEY, VFS_KEY],
  ['agila-state-v2', 'agila-vfs-v2'],
  ['agila-state-v1', 'agila-vfs-v1'],
  ['agila-state', 'agila-files'],
];

const state = {
  theme: 'madilim', fontSize: 14, tabSize: 2,
  fontFamily: 'ui-monospace, "Cascadia Code", "Fira Code", Menlo, Consolas, monospace',
  autoRun: false, showGutter: true, autoCloseSidebar: true, tabAutocomplete: true,
  currentFile: '/main.agila', openFiles: ['/main.agila']
};

function safeGetItem(key){ try { return localStorage.getItem(key); } catch { return null; } }
function safeSetItem(key, value){ try { localStorage.setItem(key, value); return true; } catch { return false; } }
function safeRemoveItem(key){ try { localStorage.removeItem(key); return true; } catch { return false; } }

function loadState(){
  let rawState = null, rawVfs = null, migratedFrom = null;
  for (const [stateKey, vfsKey] of STORAGE_PAIRS){
    const candidateState = safeGetItem(stateKey);
    const candidateVfs = safeGetItem(vfsKey);
    if (candidateState || candidateVfs){
      rawState = candidateState; rawVfs = candidateVfs;
      if (stateKey !== STORAGE_KEY) migratedFrom = stateKey;
      break;
    }
  }
  let warning = null;
  if (rawState){
    try {
      const saved = JSON.parse(rawState);
      if (saved && typeof saved === 'object' && !Array.isArray(saved)){
        for (const key of Object.keys(state)) if (Object.prototype.hasOwnProperty.call(saved, key)) state[key] = saved[key];
      }
    } catch { warning = 'May naka-save na settings na hindi mabasa — ginamit ang default.'; }
  }
  if (rawVfs && !VFS.deserialize(rawVfs)){
    // Never drop the user's only copy: keep it, warn, and start from the defaults.
    safeSetItem(VFS_BACKUP_KEY, rawVfs);
    warning = 'Hindi mabasa ang naka-save na files. Nasa "' + VFS_BACKUP_KEY + '" ang kopya; binuksan muna ang default na file.';
  }
  if (!['madilim','maliwanag','dagat','gubat'].includes(state.theme)) state.theme = 'madilim';
  state.fontSize = Number.isFinite(Number(state.fontSize)) ? Math.max(11, Math.min(24, Number(state.fontSize))) : 14;
  state.tabSize = [2,4,6,8].includes(Number(state.tabSize)) ? Number(state.tabSize) : 2;
  const allowedFonts = ['ui-monospace, "Cascadia Code", "Fira Code", Menlo, Consolas, monospace','"Cascadia Code", monospace','"Fira Code", monospace','"JetBrains Mono", monospace','Consolas, monospace','Menlo, monospace','"Courier New", monospace'];
  if (!allowedFonts.includes(state.fontFamily)) state.fontFamily = allowedFonts[0];
  for (const key of ['autoRun','showGutter','autoCloseSidebar','tabAutocomplete']) if (typeof state[key] !== 'boolean') state[key] = key === 'showGutter' || key === 'autoCloseSidebar' || key === 'tabAutocomplete';
  let legacyCode = null;
  try { const previous = rawState ? JSON.parse(rawState) : null; if (previous && typeof previous.code === 'string') legacyCode = previous.code; } catch {}
  if (!VFS.find('/main.agila')) VFS.createFile('/main.agila', legacyCode || DEFAULT_CODE);
  if (!VFS.find('/lib')) VFS.createFolder('/lib');
  if (!VFS.find('/lib/helper.agila')){
    VFS.createFile('/lib/helper.agila', `// Helper module
gawin doble(x) {
  ibalik x * 2
}
gawin kumusta(sino) {
  ibalik "Kumusta, " + sino + "!"
}
`);
  }
  if (typeof state.currentFile !== 'string' || VFS.find(state.currentFile)?.type !== 'file') state.currentFile = '/main.agila';
  if (!Array.isArray(state.openFiles)) state.openFiles = [];
  state.openFiles = [...new Set(state.openFiles.filter(path => typeof path === 'string'))].filter(path => VFS.find(path)?.type === 'file');
  if (!state.openFiles.includes(state.currentFile)) state.openFiles.push(state.currentFile);
  if (migratedFrom) warning = (warning ? warning + ' ' : '') + 'Na-migrate ang lumang save (' + migratedFrom + ').';
  return { warning, migratedFrom };
}

let saveTimer = null;
function scheduleSave(){ clearTimeout(saveTimer); saveTimer = setTimeout(saveState, 500); }

let lastSaveFailure = null;
function reportSaveFailure(err){
  const detail = err && err.name ? err.name : 'error';
  const message = 'Hindi ma-save sa browser storage (' + detail + '). I-download ang project para hindi mawala ang gawa mo.';
  if (lastSaveFailure === message) return;
  lastSaveFailure = message;
  termWriteErr(message);
  const banner = document.getElementById('storageWarning');
  if (banner){ banner.textContent = message; banner.hidden = false; }
}
function clearSaveFailure(){
  if (!lastSaveFailure) return;
  lastSaveFailure = null;
  const banner = document.getElementById('storageWarning');
  if (banner) banner.hidden = true;
}
function saveState(){
  if (!safeSetItem(STORAGE_KEY, JSON.stringify(state))){ reportSaveFailure(new Error('quota')); return false; }
  if (!safeSetItem(VFS_KEY, VFS.serialize())){ reportSaveFailure(new Error('quota')); return false; }
  clearSaveFailure();
  return true;
}

/* ---- Whole-project backup (settings + every file) -------------------------- */
function projectSnapshot(){
  return JSON.stringify({
    app: 'agila', version: 3, savedAt: new Date().toISOString(),
    settings: { theme: state.theme, fontSize: state.fontSize, tabSize: state.tabSize, fontFamily: state.fontFamily },
    files: VFS.tree,
  }, null, 2);
}
function exportProject(){
  const stamp = new Date().toISOString().slice(0, 10);
  downloadTextFile(projectSnapshot(), 'agila-project-' + stamp + '.json', 'application/json');
  termWriteOk('Na-download ang buong project (files + settings).');
}
function importProject(){
  const input = document.createElement('input');
  input.type = 'file'; input.accept = '.json,application/json';
  input.onchange = event => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = readEvent => {
      let data;
      try { data = JSON.parse(String(readEvent.target.result || '')); }
      catch { termWriteErr('Hindi JSON ang file — hindi na-import.'); return; }
      const files = data && (data.files || data.tree);
      if (!files || !VFS.deserialize(JSON.stringify(files))){
        termWriteErr('Hindi tugma ang laman ng backup — hindi na-import.');
        return;
      }
      if (data.settings && typeof data.settings === 'object'){
        if (['madilim','maliwanag','dagat','gubat'].includes(data.settings.theme)) state.theme = data.settings.theme;
        const size = Number(data.settings.fontSize); if (Number.isFinite(size)) state.fontSize = Math.max(11, Math.min(24, size));
        const tabs = Number(data.settings.tabSize); if ([2,4,6,8].includes(tabs)) state.tabSize = tabs;
        if (typeof data.settings.fontFamily === 'string') state.fontFamily = data.settings.fontFamily;
      }
      state.currentFile = '/main.agila';
      state.openFiles = ['/main.agila'];
      const content = VFS.read(state.currentFile);
      elCode.value = content === null ? DEFAULT_CODE : content;
      applySettings();
      renderFileTabs();
      saveState();
      termClear();
      termWriteOk('Na-import ang project. Buksan ang Explorer para sa iba pang files.');
    };
    reader.onerror = () => termWriteErr('Hindi mabasa ang file.');
    reader.readAsText(file);
  };
  input.click();
}
function applySettings(){
  document.body.setAttribute('data-theme', state.theme);
  document.documentElement.style.setProperty('--fs', state.fontSize + 'px');
  document.documentElement.style.setProperty('--ts', state.tabSize);
  document.documentElement.style.setProperty('--ff', state.fontFamily);
  elGutter.classList.toggle('hidden', !state.showGutter);
  refreshEditor();
}

function openFile(path){
  if (state.currentFile === path){ renderFileTabs(); return; }
  const content = VFS.read(path);
  if (content === null) return;
  if (state.currentFile) VFS.write(state.currentFile, elCode.value);
  if (!Array.isArray(state.openFiles)) state.openFiles = [];
  if (!state.openFiles.includes(path)) state.openFiles.push(path);
  elCode.value = content;
  state.currentFile = path;
  renderFileTabs();
  refreshEditor();
  clearErrorOverlay();
  saveState();
}

function getSlots(){
  try {
    const value = JSON.parse(safeGetItem(SLOTS_KEY) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}
function setSlots(s){
  if (!safeSetItem(SLOTS_KEY, JSON.stringify(s))){
    termWriteErr('Hindi ma-save ang slots — puno o naka-disable ang storage.');
  }
}

/* ============================================================================
   PAUSE / STEP / BREAKPOINTS
   ============================================================================ */
let paused = false;
let pausedResolve = null;
let forcePauseOnce = false;
let RUNNING = false;
let currentPauseEnv = null;

function pauseProgram(){ if (RUNNING && !paused){ paused = true; setStatus('Naka-pause', 'pause'); setTermStatus('Naka-pause', 'pause'); document.getElementById('btnPauseLabel').textContent = 'Resume'; updateDebugButtons(); } }
function resumeProgram(){ if (paused){ paused = false; if (pausedResolve){ const r = pausedResolve; pausedResolve = null; r(); } setStatus('Tumatakbo...', 'run'); setTermStatus('Tumatakbo...', 'run'); document.getElementById('btnPauseLabel').textContent = 'Pause'; updateDebugButtons(); } }
function stepProgram(){ if (!paused || !RUNNING) return; paused = false; forcePauseOnce = true; if (pausedResolve){ const r = pausedResolve; pausedResolve = null; r(); } }

document.getElementById('btnPause').addEventListener('click', () => { if (paused) resumeProgram(); else pauseProgram(); });
document.getElementById('btnStep').addEventListener('click', stepProgram);

function updateDebugButtons(){
  document.getElementById('btnPause').disabled = !RUNNING;
  document.getElementById('btnStep').disabled = !paused;
  document.getElementById('btnStop').disabled = !RUNNING;
  document.getElementById('btnRun').disabled = RUNNING;
  document.getElementById('btnPauseLabel').textContent = paused ? 'Resume' : 'Pause';
}

/* ============================================================================
   RUN
   ============================================================================ */
/* How many interpreter steps run between event-loop yields. Without this the browser
   never gets a chance to paint or to process Stop/Pause, so a runaway program froze the tab. */
const STEPS_PER_YIELD = 2000;

/* Host (JavaScript) failures must never reach the learner raw. */
function normalizeRunError(err){
  if (err instanceof SulatError) return err;
  if (err && err.__thrown) return err;
  if (err === BREAK_SIGNAL || err === CONTINUE_SIGNAL || err instanceof ReturnSignal) return err;
  const detail = err && err.message ? err.message : String(err);
  if (err instanceof RangeError || /call stack/i.test(detail)){
    return new SulatError('Sobrang lalim ng pagtakbo (stack overflow). Bawasan ang recursion o ang laki ng datos.', RUNCTX.lastLine, 0);
  }
  return new SulatError('May panloob na error: ' + detail, RUNCTX.lastLine, 0);
}

async function runProgram(options = {}){
  if (RUNNING){
    // Saying so is better than appearing to do nothing (the click used to be swallowed).
    if (!options.captureOutput) termWriteSys('Tumatakbo pa ang program — pindutin ang Tigil kung gusto mong ihinto ito.');
    return null;
  }
  const capture = options && options.captureOutput ? [] : null;
  const previousCapture = outputCapture;
  if (capture) outputCapture = capture;
  const src = elCode.value;
  const currentFile = state.currentFile || '/main.agila';
  RUNCTX.ticks = 0; RUNCTX.stop = false; RUNCTX.depth = 0; RUNCTX.lastLine = 0;
  RUNCTX.modules = null; RUNCTX.moduleStack = [currentFile];
  paused = false; forcePauseOnce = false; currentPauseEnv = null;
  clearErrorOverlay();

  const printHeader = () => {
    if (options.terminalCommand) termWrite('agila › ' + options.terminalCommand + '\n', 'in-prompt');
    termWriteSys('Patakbo: ' + currentFile);
  };

  let ast;
  try { ast = new Parser(tokenize(src)).parseProgram(); }
  catch (err){
    // Do not clear: the previous run's output is usually what you are comparing against.
    printHeader();
    showError(err); setStatus('May error', 'err'); setTermStatus('Error', 'err');
    if (capture) outputCapture = previousCapture;
    return { output: capture ? capture.join('') : null, error: err };
  }

  termClear(); printHeader();
  RUNNING = true;
  setStatus('Tumatakbo...', 'run');
  setTermStatus('Tumatakbo...', 'run');
  updateDebugButtons();
  const t0 = performance.now();
  const env = new Env(null);
  let runError = null;

  try {
    const gen = execProgram(ast, env);
    let step = gen.next();
    let sinceYield = 0;
    while (!step.done){
      const ev = step.value;
      let inputValue;
      if (ev && ev.type === 'input'){
        inputValue = await requestInput(ev.prompt);
      } else if (ev && ev.type === 'sleep'){
        await new Promise(r => setTimeout(r, Math.max(0, Math.floor(Number(ev.ms) || 0))));
      } else if (ev && ev.type === 'step'){
        currentPauseEnv = ev.env;
        showCurrentLine(ev.line);
        // Render here, when the statement has already run: rendering after the resume
        // below showed the value from one statement earlier.
        if (currentView === 'inspector') renderInspector();
        if (forcePauseOnce){ forcePauseOnce = false; paused = true; }
        if (!options.captureOutput && breakpoints.has(ev.line)) paused = true;
        if (paused){
          setStatus('Naka-pause', 'pause'); setTermStatus('Naka-pause', 'pause');
          updateDebugButtons();
          await new Promise(r => { pausedResolve = r; });
          // Tigil while paused used to fall through and execute one more statement.
          if (RUNCTX.stop) throw fatalError('Pinigil ang program.');
          setStatus('Tumatakbo...', 'run'); setTermStatus('Tumatakbo...', 'run');
          updateDebugButtons();
        }
      }
      // Yield to the browser so the UI can paint and Stop/Pause clicks are handled.
      if (++sinceYield >= STEPS_PER_YIELD){
        sinceYield = 0;
        await new Promise(r => setTimeout(r, 0));
        if (RUNCTX.stop) throw fatalError('Pinigil ang program.');
      }
      step = gen.next(inputValue);
    }
  } catch (err){
    runError = normalizeRunError(err);
    showError(runError); setStatus('May error', 'err'); setTermStatus('Error', 'err');
  } finally {
    // Always release the run lock, even if the UI threw while reporting the error.
    RUNNING = false; paused = false; forcePauseOnce = false; pausedResolve = null; currentPauseEnv = null;
    RUNCTX.stop = false;
    updateDebugButtons();
    showCurrentLine(0);
    if (currentView === 'inspector') renderInspector();
    if (capture) outputCapture = previousCapture;
  }

  const dt = (performance.now() - t0).toFixed(1);
  if (!runError){
    setStatus('Tapos', ''); setTermStatus('Tapos', '');
    termWriteSys(`Natapos sa ${dt}ms`);
  } else if (!capture){
    // The run did not finish: the error (or "Pinigil ang program.") is already shown,
    // so do not claim it completed after 957ms — just say how long it lasted.
    termWriteSys(`Huminto pagkatapos ng ${dt}ms.`);
  }
  return { output: capture ? capture.join('') : null, error: runError };
}


/* ============================================================================
   DRAWER VIEWS
   ============================================================================ */
const elDrawer = document.getElementById('drawer');
const elDrawerBody = document.getElementById('drawerBody');
const elDrawerTitle = document.getElementById('drawerTitle');
let currentView = null;

const VIEW_TITLES = {
  explorer:'Explorer', docs:'Dokumentasyon', keywords:'Mga Keyword', examples:'Mga Halimbawa',
  lessons:'Guided Lessons', challenges:'Challenges',
  inspector:'Variables', slots:'Save Slots', goals:'Goals', license:'License',
  settings:'Settings', about:'Tungkol'
};

function openView(view){
  if (currentView === view){ closeView(); return; }
  currentView = view;
  elDrawerTitle.textContent = VIEW_TITLES[view] || view;
  elDrawer.classList.add('open');
  document.querySelectorAll('.rail-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  renderView(view);
}
function closeView(){
  currentView = null;
  elDrawer.classList.remove('open');
  document.querySelectorAll('.rail-btn').forEach(b => b.classList.remove('active'));
}
function maybeAutoCloseSidebar(){ if (state.autoCloseSidebar) closeView(); }
function renderView(view){
  if (view === 'explorer') renderExplorer();
  else if (view === 'docs') renderDocs();
  else if (view === 'keywords') renderKeywordGuide();
  else if (view === 'examples') renderExamples();
  else if (view === 'lessons') renderLessons();
  else if (view === 'challenges') renderChallenges();
  else if (view === 'inspector') renderInspector();
  else if (view === 'slots') renderSlots();
  else if (view === 'goals') renderGoals();
  else if (view === 'license') renderLicense();
  else if (view === 'settings') renderSettings();
  else if (view === 'about') renderAbout();
}
document.querySelectorAll('.rail-btn').forEach(b => b.addEventListener('click', () => openView(b.dataset.view)));
document.getElementById('drawerClose').addEventListener('click', closeView);

elDrawerBody.addEventListener('click', async (e) => {
  const lessonButton = e.target.closest('[data-lesson-open]');
  if (lessonButton){ loadLesson(lessonButton.dataset.lessonOpen); return; }
  const lessonDone = e.target.closest('[data-lesson-done]');
  if (lessonDone){ toggleLessonDone(lessonDone.dataset.lessonDone); renderLessons(); return; }
  const challengeLoad = e.target.closest('[data-challenge-load]');
  if (challengeLoad){
    const challenge = CHALLENGES.find(item => item.id === challengeLoad.dataset.challengeLoad);
    if (challenge){
      activeChallengeId = challenge.id;
      elCode.value = challenge.starter;
      refreshEditor();
      if (state.currentFile) VFS.write(state.currentFile, elCode.value);
      saveState();
      const feedback = document.getElementById('feedback-' + challenge.id);
      if (feedback){ feedback.className='challenge-feedback'; feedback.textContent='Starter code loaded. Edit it, then press Check code.'; }
    }
    return;
  }
  const challengeCheck = e.target.closest('[data-challenge-check]');
  if (challengeCheck){ await checkChallenge(challengeCheck.dataset.challengeCheck); return; }
  const challengeReset = e.target.closest('[data-challenge-reset]');
  if (challengeReset){
    if (confirm('I-reset ang progress ng lahat ng challenges?')){
      safeRemoveItem(CHALLENGE_KEY);
      renderChallenges();
      termWriteOk('Na-reset ang progress ng challenges.');
    }
    return;
  }
  const codeBlock = e.target.closest('.doc-code');
  if (codeBlock){
    const text = codeBlock.dataset.code || codeBlock.textContent;
    navigator.clipboard?.writeText(text).then(() => {
      const old = codeBlock.style.borderLeftColor;
      codeBlock.style.borderLeftColor = '#3fb950';
      setTimeout(() => { codeBlock.style.borderLeftColor = old; }, 400);
    }).catch(() => {});
    return;
  }
  const exCard = e.target.closest('.ex-card');
  if (exCard){
    const ex = EXAMPLES.find(x => x.id === exCard.dataset.id);
    if (ex){
      elCode.value = ex.code; refreshEditor();
      VFS.write(state.currentFile, ex.code);
      saveState();
      maybeAutoCloseSidebar();
      termClear(); termWriteOk('Na-load ang halimbawa: ' + ex.title);
      termWriteSys(COARSE_POINTER ? 'I-tap ang Takbo para patakbuhin.' : 'I-click ang Takbo o Ctrl+Enter para patakbuhin.');
    }
  }
});
elDrawerBody.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' '){
    const toggle = e.target.closest('.switch[role="switch"]');
    if (toggle){ e.preventDefault(); toggle.click(); return; }
  }
  const card = e.target.closest('.ex-card');
  if (card && (e.key === 'Enter' || e.key === ' ')){
    e.preventDefault();
    card.click();
  }
});
elDrawerBody.addEventListener('click', (e) => {
  if (!state.autoCloseSidebar || !elDrawer.classList.contains('open')) return;
  if (e.target.closest('[data-challenge-check]') || e.target.closest('[data-challenge-load]') ||
      e.target.closest('[data-challenge-reset]') || e.target.closest('.file-node.folder')) return;
  if (e.target.closest('button,[role="button"],.switch,.doc-code')) maybeAutoCloseSidebar();
});
elDrawerBody.addEventListener('change', (e) => {
  if (!state.autoCloseSidebar || !elDrawer.classList.contains('open')) return;
  if (e.target.id === 'exampleLevelFilter') return;
  if (e.target.id === 'setFontFamily' || e.target.id === 'setFontSize' || e.target.id === 'setTabSize') maybeAutoCloseSidebar();
});

/* ---- Explorer ---- */
let explorerTargetFolder = null;
function getExplorerTargetFolder(){
  if (explorerTargetFolder){
    const selected = VFS.find(explorerTargetFolder);
    if (selected && selected.type === 'folder') return explorerTargetFolder;
    explorerTargetFolder = null;
  }
  const current = state.currentFile || '/main.agila';
  const slash = current.lastIndexOf('/');
  const parentPath = current.slice(0, slash) || '/';
  return VFS.find(parentPath)?.type === 'folder' ? parentPath : '/';
}
function renderExplorer(){
  elDrawerBody.innerHTML = `
    <div class="fs-toolbar">
      <span class="fs-path" id="fsTargetPath">New items in: ${esc(getExplorerTargetFolder())}</span>
      <button id="fsNewFile" title="Bagong file">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg>
      </button>
      <button id="fsNewFolder" title="Bagong folder">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>
      </button>
    </div>
    <div class="file-tree" id="fileTree"></div>
  `;
  const tree = document.getElementById('fileTree');
  tree.innerHTML = renderTreeNodes(VFS.tree, '');
  tree.addEventListener('click', (e) => {
    const node = e.target.closest('.file-node');
    if (!node) return;
    const path = node.dataset.path;
    const isFolder = node.classList.contains('folder');
    if (isFolder){
      explorerTargetFolder = path;
      tree.querySelectorAll('.file-node.folder.selected').forEach(folder => folder.classList.remove('selected'));
      node.classList.add('selected');
      document.getElementById('fsTargetPath').textContent = 'New items in: ' + path;
      const children = node.nextElementSibling;
      if (children && children.classList.contains('file-children')){
        children.classList.toggle('hidden');
        const expanded = !children.classList.contains('hidden');
        node.setAttribute('aria-expanded', String(expanded));
        const chev = node.querySelector('.fn-chev');
        if (chev) chev.classList.toggle('open', expanded);
      }
    } else {
      openFile(path);
      renderExplorer();
    }
  });
  tree.addEventListener('keydown', (e) => {
    const node = e.target.closest('.file-node');
    if (node && (e.key === 'Enter' || e.key === ' ')){
      e.preventDefault();
      node.click();
    }
  });
  document.getElementById('fsNewFile').addEventListener('click', () => newFileOrFolder('file'));
  document.getElementById('fsNewFolder').addEventListener('click', () => newFileOrFolder('folder'));
}
function renderTreeNodes(node, path, depth = 0){
  if (node.type === 'file'){
    const cls = path === state.currentFile ? ' active' : '';
    return `<div class="file-node${cls}" data-path="${esc(path)}" role="button" tabindex="0" aria-label="Open file ${esc(node.name)}">
      <svg class="fn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/></svg>
      <span class="fn-name">${esc(node.name)}</span>
    </div>`;
  }
  const children = node.children.map(c => {
    const properPath = (path === '' || path === '/') ? '/' + c.name : path + '/' + c.name;
    return renderTreeNodes(c, properPath, depth + 1);
  }).join('');
  if (path === '') return children;
  const selectedClass = getExplorerTargetFolder() === path ? ' selected' : '';
  return `<div class="file-node folder${selectedClass}" data-path="${esc(path)}" role="button" tabindex="0" aria-label="Select folder ${esc(node.name)}" aria-expanded="true">
    <svg class="fn-chev open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9,6 15,12 9,18"/></svg>
    <svg class="fn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/></svg>
    <span class="fn-name">${esc(node.name)}</span>
  </div>
  <div class="file-children">${children}</div>`;
}
async function newFileOrFolder(type){
  const name = await askText({
    title: type === 'file' ? 'Pangalan ng bagong file' : 'Pangalan ng bagong folder',
    placeholder: type === 'file' ? 'halimbawa: test.agila' : 'halimbawa: mga-gawain',
  });
  if (!name) return;
  const basePath = getExplorerTargetFolder();
  const fullPath = (basePath === '/' ? '/' : basePath + '/') + name;
  if (type === 'file'){
    if (!VFS.createFile(fullPath, '')){ termWriteErr('Hindi nagawa — baka may existing na.'); return; }
  } else {
    if (!VFS.createFolder(fullPath)){ termWriteErr('Hindi nagawa — baka may existing na.'); return; }
  }
  saveState();
  renderExplorer();
}

/* ---- Inspector ---- */
function renderInspector(){
  if (!currentPauseEnv && !RUNNING){
    elDrawerBody.innerHTML = '<div class="inspector-empty">Patakbuhin ang program para makita ang mga variables.</div>';
    return;
  }
  const env = currentPauseEnv;
  if (!env){ elDrawerBody.innerHTML = '<div class="inspector-empty">Walang variables pa.</div>'; return; }
  const rows = [];
  let e = env; const seen = new Set();
  while (e){
    for (const [k, v] of e.vars){
      if (seen.has(k)) continue;
      seen.add(k);
      rows.push({ name: k, val: v, type: typeName(v) });
    }
    e = e.parent;
  }
  rows.sort((a, b) => a.name.localeCompare(b.name));
  if (!rows.length){ elDrawerBody.innerHTML = '<div class="inspector-empty">Walang variables.</div>'; return; }
  elDrawerBody.innerHTML = `
    <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/></svg>Variables (${rows.length})</h3>
    <div class="inspector-list">
      ${rows.map(r => `<div class="inspector-row">
        <span class="ir-name">${esc(r.name)}</span>
        <span class="ir-type">${esc(r.type)}</span>
        <span class="ir-val">${esc(fmt(r.val))}</span>
      </div>`).join('')}
    </div>
    <p style="font-size:11px;color:var(--muted);margin-top:14px;">Real-time ito habang naka-pause o step mode.</p>
  `;
}

/* ---- Slots ---- */
function renderSlots(){
  const slots = getSlots();
  const keys = Object.keys(slots).sort((a, b) => slots[b].saved - slots[a].saved);
  let html = `
    <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17,21 17,13 7,13 7,21"/></svg>Save Slots</h3>
    <button class="btn" id="slotSaveBtn" style="width:100%;margin-bottom:12px;">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:12px;height:12px;"><polyline points="20,6 9,17 4,12"/></svg>
      I-save ang kasalukuyang code
    </button>`;
  if (!keys.length){
    html += '<div class="inspector-empty">Wala pang naka-save.</div>';
  } else {
    html += keys.map(k => {
      const s = slots[k];
      const d = new Date(s.saved).toLocaleString('fil-PH');
      return `<div class="slot-row" data-name="${esc(k)}">
        <span class="sr-name">${esc(k)}</span>
        <span class="sr-date">${esc(d)}</span>
        <div class="sr-actions">
          <button data-act="load" title="Load"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17,8 12,3 7,8"/><line x1="12" y1="3" x2="12" y2="15"/></svg></button>
          <button data-act="delete" title="Delete"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg></button>
        </div>
      </div>`;
    }).join('');
  }
  elDrawerBody.innerHTML = html;

  document.getElementById('slotSaveBtn').addEventListener('click', async () => {
    const name = await askText({ title: 'Pangalan ng slot', placeholder: 'halimbawa: bago-bago' });
    if (!name) return;
    const s = getSlots();
    s[name] = { code: elCode.value, saved: Date.now() };
    setSlots(s);
    renderSlots();
    termWriteOk('Na-save sa slot: ' + name);
  });

  elDrawerBody.querySelectorAll('.slot-row').forEach(row => {
    row.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const name = row.dataset.name;
      const act = btn.dataset.act;
      if (act === 'load'){
        const s = getSlots();
        if (s[name]){
          elCode.value = s[name].code;
          refreshEditor();
          if (state.currentFile) VFS.write(state.currentFile, elCode.value);
          saveState();
          termWriteOk('Na-load ang slot: ' + name);
        }
      } else if (act === 'delete'){
        if (confirm('Burahin ang slot "' + name + '"?')){
          const s = getSlots();
          delete s[name];
          setSlots(s);
          renderSlots();
          termWriteOk('Nabura: ' + name);
        }
      }
    });
  });
}

/* ---- Goals ---- */
function renderGoals(){
  elDrawerBody.innerHTML = `
    <div class="about-flag"></div>
    <h3>Bakit Ginawa ang AGILA</h3>
    <div class="goal-box">
      <p>Maraming gustong matuto ng coding pero nahihirapan sa English na keywords. Gumagamit ang AGILA ng Filipino words para mas madaling maintindihan ang mga unang lesson.</p>
      <p>Hindi nito papalitan ang ibang programming languages. Tinutulungan ka nitong matutunan ang basics para mas madali kang makalipat sa ibang tools at languages sa susunod.</p>
    </div>
    <h3>Mga Goal</h3>
    <ul>
      <li>Gawing libre at madaling subukan ang basic coding.</li>
      <li>Gumamit ng Filipino sa mga lesson at halimbawa.</li>
      <li>Ituro ang variables, conditions, loops, functions, at debugging.</li>
      <li>Tulungan ang mga guro na magpakita ng simpleng coding examples.</li>
      <li>Hikayatin ang learners na gumawa ng maliliit na proyekto at matuto sa errors.</li>
      <li>Tanggapin ang bug reports at suggestions para mapaganda pa ang app.</li>
      <li>Ipaliwanag nang malinaw kung saan naka-save ang code at ano ang limitasyon ng app.</li>
    </ul>
    <h3>Para Kanino</h3>
    <ul>
      <li>Mga estudyanteng nagsisimula pa lang mag-code.</li>
      <li>Mga guro na gustong gumamit ng Filipino examples.</li>
      <li>Mga taong gustong matuto sa sariling bilis.</li>
      <li>Mga gustong sumubok ng coding bago gumamit ng mas malaking setup.</li>
    </ul>
    <h3>Paano Namin Gustong Gumana ang AGILA</h3>
    <div class="goal-box">
      <p><strong>Madaling sundan:</strong> simple ang examples at malinaw ang error messages.</p>
      <p><strong>Libre gamitin:</strong> walang subscription sa standalone na app na ito.</p>
      <p><strong>Maingat sa data:</strong> naka-save sa browser ang code at settings.</p>
      <p><strong>Tapat sa limitasyon:</strong> learning tool ito, hindi kapalit ng professional coding tools.</p>
    </div>
    <h3>Mga Gusto Pang Ayusin</h3>
    <ol>
      <li>Magdagdag ng mas maraming beginner lessons at exercises.</li>
      <li>Pagandahin pa ang Filipino docs at glossary.</li>
      <li>Dagdagan ang tests para mas madaling mahuli ang bugs.</li>
      <li>Pagandahin ang paggamit sa phone at keyboard navigation.</li>
      <li>Kumuha ng feedback mula sa students at teachers.</li>
    </ol>
    <h3>Paalala</h3>
    <div class="goal-box">
      <p>Iniimbak ng browser ang code at settings sa local storage. Mag-download o gumawa ng backup kung ayaw mong mawala ang gawa mo kapag nag-clear ka ng browser data.</p>
      <p>Huwag magpatakbo ng code na hindi mo pinagkakatiwalaan sa device na may sensitibong files. Pang-practice ang AGILA at hindi ito security sandbox.</p>
    </div>
  `;
}

/* ---- License ---- */
function renderLicense(){
  elDrawerBody.innerHTML = `
    <div class="about-flag"></div>
    <h3>MIT License</h3>
    <div class="goal-box">
      <p><strong>Simple version:</strong> libreng gamitin, kopyahin, baguhin, at ibahagi ang AGILA — puwede rin itong gamitin sa trabaho o ibenta. Ang tanging hinihingi: huwag alisin ang copyright notice at ang lisensyang ito kapag ipinamahagi mo ito o ang binago mong bersyon.</p>
      <p><strong>Walang garantiya:</strong> ibinibigay ang AGILA nang "as is". Kung may mabali o may mawalang data habang ginagamit mo ito, wala kang habol sa may-ari. Basahin ang buong teksto sa ibaba o sa <code>LICENSE.md</code>.</p>
    </div>
    <div class="license-box">MIT License

Copyright (c) 2026 nardjay

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.</div>
    <h3>Mabilis na Buod</h3>
    <table class="ref">
      <tr><th>Gamit</th><th>Pwede?</th></tr>
      <tr><td>Personal na pag-aaral</td><td>Oo, libre</td></tr>
      <tr><td>Gamit sa classroom o community learning</td><td>Oo, libre</td></tr>
      <tr><td>Kopyahin, baguhin, at ibahagi</td><td>Oo, isama ang copyright notice at lisensya</td></tr>
      <tr><td>Ibenta o isama sa bayad na produkto</td><td>Oo, isama pa rin ang notice</td></tr>
      <tr><td>Alisin ang copyright notice bago ipamahagi</td><td>Hindi</td></tr>
      <tr><td>Asahan ang warranty o suporta</td><td>Hindi, "as is" ang ibinibigay</td></tr>
    </table>
    <p class="goal-box"><strong>Bakit MIT:</strong> pinakamadaling intindihin at pinaka-karaniwang lisensya para sa maliliit na language at learning project. Bukas ito sa lahat — estudyante, guro, at kumpanya — kaya mas madaling makakuha ng contributor at makarating sa mga classroom. Kung kailangan ng mas maraming proteksyon (halimbawa, patent o trademark), ang Apache-2.0 ang karaniwang susunod na opsyon.</p>
  `;
}

/* ---- Docs ---- */
function renderDocs(){
  elDrawerBody.innerHTML = `
<h3>Ang Layunin</h3>
<div class="goal-box">
<p><strong>AGILA ay programming language na Filipino.</strong> Lahat ng keywords ay Tagalog — <code>kung</code> instead of <code>if</code>, <code>habang</code> instead of <code>while</code>, <code>gawin</code> instead of <code>function</code>. Kung marunong kang mag-Tagalog, marunong ka nang mag-code.</p>
</div>

<h3>Paano Magsimula</h3>
<ol>
<li>Kung baguhan, buksan ang <strong>Lessons</strong> o magsimula sa <strong>Beginner examples</strong></li>
<li>Mag-type o mag-edit ng code sa editor</li>
<li>I-click ang <strong>Takbo</strong> (o <code>Ctrl+Enter</code>); subukan ang <strong>Challenges</strong> para i-check ang output mo</li>
<li>Sa terminal, i-type ang <code>check</code> para suriin ang syntax o <code>run</code> para patakbuhin ang code sa editor; gamitin ang <code>ls</code> para sa mga file at <code>help</code> para sa listahan ng command</li>
<li>Tingnan ang output sa terminal; i-type ang <code>help</code> para sa iba pang command</li>
<li>Gamitin ang <strong>Pause</strong>, <strong>Step</strong>, at <strong>breakpoints</strong> para mag-debug</li>
</ol>

<h3>Terminal Commands</h3>
<p>Ang code ay nasa editor; sa terminal, mag-type ng command at pindutin ang Enter. Gamitin ang <code>run</code> para patakbuhin, <code>check</code> para tingnan ang syntax, <code>ls</code> para ilista ang files, <code>open /path/file.agila</code> para buksan sa bagong tab, at <code>help</code> para sa buong listahan.</p>
<p><code>save</code> ay nagda-download ng kasalukuyang file; <code>load</code> ay nag-i-import ng file bilang bagong tab; <code>export</code> ay nagda-download ng terminal output; <code>copy</code> ay kumokopya ng output; <code>clear</code> ay naglilinis nito. Gamitin ang <code>save pangalan</code> para pumili ng pangalan. Puwedeng i-on o i-off ang Tab completion sa Settings.</p>

<h3>Unang Program: ano ang nangyayari?</h3>
<p>Subukan ito. Ang bawat linya ay isang utos. Ang pangalan sa kaliwa ng <code>=</code> ay lalagyan ng value; ang <code>sabihin()</code> naman ang nagpapakita ng resulta sa terminal.</p>
<div class="doc-code" data-code='bilang pangalan = "Lina"
bilang paboritongBilang = 7
sabihin("Kumusta, " + pangalan)
sabihin("Doblihin: " + (paboritongBilang * 2))'>bilang pangalan = "Lina"
bilang paboritongBilang = 7
sabihin("Kumusta, " + pangalan)
sabihin("Doblihin: " + (paboritongBilang * 2))</div>
<p><strong>Subukan:</strong> palitan ang pangalan at bilang, tapos i-click ang Takbo. Ang code block sa Docs ay maaari ring i-click para kopyahin.</p>

<h3>Variables</h3>
<p>Ang variable ay pangalan na nagtatabi ng value para magamit mo ulit. Gamitin ang <code>bilang</code> o ang mas madaling alias nitong <code>lagay</code>. Puwedeng palitan ang value sa susunod na linya. Gumamit ng pangalan na madaling maintindihan; walang space sa pangalan.</p>
<p><strong>Tandaan:</strong> kahit <em>bilang</em> ang salita, hindi ito para sa numero lang. Puwede nitong itabi ang text (<code>bilang pangalan = "Mia"</code>), listahan, object, o kahit anong value.</p>
<div class="doc-code" data-code='bilang pangalan = "Juan"
bilang edad = 25
bilang buhay = totoo
bilang wala_pa = wala'>bilang pangalan = "Juan"
bilang edad = 25
bilang buhay = totoo
bilang wala_pa = wala</div>

<p>May apat na karaniwang value: numero gaya ng <code>25</code>, text na nasa panipi gaya ng <code>"Kamusta"</code>, sagot na oo/mali (<code>totoo</code> o <code>mali</code>), at walang value na <code>wala</code>. Ang <code>uri(value)</code> ay tumutulong makita kung anong uri ng value iyon.</p>
<div class="doc-code" data-code='sabihin(uri(25))
sabihin(uri("ulan"))
sabihin(uri(totoo))'>sabihin(uri(25))
sabihin(uri("ulan"))
sabihin(uri(totoo))</div>

<h3>String Formatting</h3>
<div class="doc-code" data-code='sabihin("Kumusta, {}!", "Pilipinas")
bilang x = 10
sabihin(f"Ang x ay {x}, doble ay {x * 2}")'>sabihin("Kumusta, {}!", "Pilipinas")
bilang x = 10
sabihin(f"Ang x ay {x}, doble ay {x * 2}")</div>

<p>Sa text, puwedeng pagdugtungin ang mga piraso gamit ang <code>+</code>. Ang f-string na nagsisimula sa <code>f"..."</code> ay mas madaling basahin kapag may variable sa pangungusap: ilagay ang pangalan nito sa loob ng <code>{ }</code>.</p>

<h3>Conditions</h3>
<div class="doc-code" data-code='bilang edad = 20

kung (edad >= 18) {
  sabihin("Adult ka na.")
} kundi kung (edad >= 13) {
  sabihin("Teenager ka pa.")
} kundi {
  sabihin("Bata ka pa.")
}'>bilang edad = 20

kung (edad >= 18) {
  sabihin("Adult ka na.")
} kundi kung (edad >= 13) {
  sabihin("Teenager ka pa.")
} kundi {
  sabihin("Bata ka pa.")
}</div>

<p>Ang paghahambing ay nagbibigay ng sagot na totoo o mali: <code>==</code> magkapareho, <code>!=</code> magkaiba, <code>&gt;</code> mas malaki, <code>&lt;</code> mas maliit, at may katumbas na <code>&gt;=</code> at <code>&lt;=</code>. Tandaan: <code>=</code> ay paglalagay ng value; <code>==</code> ay paghahambing.</p>

<h3>Logical Operators at Powers</h3>
<p>Puwede mong gamitin ang Filipino words na <code>at</code>, <code>o</code>, at <code>hindi</code>. Puwede rin ang familiar symbols na <code>&amp;&amp;</code>, <code>||</code>, at <code>!</code>. Para sa exponent, gamitin ang <code>**</code>; right-associative ito, kaya ang <code>2 ** 3 ** 2</code> ay <code>2 ** (3 ** 2)</code>.</p>
<div class="doc-code" data-code='bilang edad = 20
bilang mayTicket = totoo
kung (edad >= 18 && mayTicket) {
  sabihin(2 ** 3)
}'>bilang edad = 20
bilang mayTicket = totoo
kung (edad >= 18 && mayTicket) {
  sabihin(2 ** 3)
}</div>

<h3>Loops</h3>
<p>Gamitin ang loop kapag kailangang ulitin ang gawain. Ang <code>habang</code> ay inuulit habang totoo ang kondisyon; siguraduhing may nagbabago para matapos ito. Ang <code>para</code> ay bagay sa pagbibilang. Ang <code>bawat</code> ay dumadaan sa bawat laman ng listahan. <code>tigil</code>/<code>hinto</code> ang loop agad; <code>ituloy</code>/<code>tuloy</code> ay lumalaktaw sa natitirang bahagi ng kasalukuyang ikot.</p>
<div class="doc-code" data-code='para (bilang i = 1; i <= 5; i = i + 1) {
  sabihin("Bilang: " + i)
}

bawat (bilang p sa ["mangga", "saging"]) {
  sabihin(p)
}

paulit (3) {
  sabihin("Hi!")
}'>para (bilang i = 1; i <= 5; i = i + 1) {
  sabihin("Bilang: " + i)
}

bawat (bilang p sa ["mangga", "saging"]) {
  sabihin(p)
}

paulit (3) {
  sabihin("Hi!")
}</div>

<p>Sa halimbawa ng <code>bawat</code>, ang <code>item</code> ay pansamantalang pangalan para sa kasalukuyang laman. Hindi kailangang dagdagan o bawasan ng isa ang index kapag bawat item ang gusto mong basahin.</p>

<h3>Functions</h3>
<p>Ang function ay pinangalanang recipe ng mga hakbang. Puwede itong tumanggap ng impormasyon sa loob ng panaklong (mga parameter) at magbalik ng resulta gamit ang <code>ibalik</code>/<code>balik</code>. Tawagin ito sa pamamagitan ng pangalan at ilagay ang aktuwal na value sa panaklong.</p>
<div class="doc-code" data-code='gawin dagdag(a, b) {
  ibalik a + b
}

gawin factorial(n) {
  kung (n <= 1) { ibalik 1 }
  ibalik n * factorial(n - 1)
}

sabihin(dagdag(2, 3))
sabihin(factorial(5))'>gawin dagdag(a, b) {
  ibalik a + b
}

gawin factorial(n) {
  kung (n <= 1) { ibalik 1 }
  ibalik n * factorial(n - 1)
}

sabihin(dagdag(2, 3))
sabihin(factorial(5))</div>

<p>Kung walang <code>ibalik</code>, walang sagot na ibibigay ang function. Puwede mong tawagin ang function nang maraming beses para hindi kopyahin ang parehong code.</p>

<h3>Lists</h3>
<p>Ang listahan ay maraming value sa loob ng <code>[ ]</code>. Ang bilang ng unang puwesto ay <code>0</code>, kaya <code>listahan[0]</code> ang unang item. Gamitin ang <code>haba()</code> para malaman kung ilang item, <code>idagdag()</code> para magdagdag, at <code>alisin()</code> para magtanggal.</p>
<div class="doc-code" data-code='bilang listahan = [10, 20, 30]
sabihin(listahan[0])
idagdag(listahan, 40)
sabihin(listahan)'>bilang listahan = [10, 20, 30]
sabihin(listahan[0])
idagdag(listahan, 40)
sabihin(listahan)</div>

<p>Halimbawa, sa listahang <code>["a", "b", "c"]</code>, ang <code>listahan[1]</code> ay <code>"b"</code>. Maaaring baguhin ang item sa pamamagitan ng <code>listahan[1] = "iba"</code>.</p>

<h3>Objects</h3>
<p>Ang object ay pangkat ng magkakaugnay na detalye. Bawat detalye ay may susi at value, gaya ng <code>pangalan: "Juan"</code>. Basahin o palitan gamit ang tuldok: <code>tao.pangalan</code>.</p>
<div class="doc-code" data-code='bilang tao = {
  pangalan: "Juan",
  edad: 25
}
sabihin(tao.pangalan)
tao.edad = tao.edad + 1'>bilang tao = {
  pangalan: "Juan",
  edad: 25
}
sabihin(tao.pangalan)
tao.edad = tao.edad + 1</div>

<p>Gamitin ang listahan para sa magkakasunod na item; object naman para sa mga detalye na may sariling pangalan.</p>

<h3>Modules</h3>
<p>Ang module ay pangkat ng mga kasangkapang handa nang gamitin. Ang <code>angkat("math")</code> ay nagbabalik ng module; gamitin ang tuldok para sa function o value nito. Puwede ring mag-angkat ng file sa project gamit ang path.</p>
<div class="doc-code" data-code='bilang math = angkat("math")
sabihin("Pi: " + math.pi)
sabihin("Root: " + math.ugat(144))'>bilang math = angkat("math")
sabihin("Pi: " + math.pi)
sabihin("Root: " + math.ugat(144))</div>
<p>Stdlib: <code>math</code>, <code>random</code>, <code>time</code>, <code>string</code>, <code>list</code></p>
<p>Custom file:</p>
<div class="doc-code" data-code='bilang h = angkat("/lib/helper.agila")
sabihin(h.doble(21))'>bilang h = angkat("/lib/helper.agila")
sabihin(h.doble(21))</div>

<p>May mga module na kasama na sa AGILA: <code>math</code>, <code>random</code>, <code>time</code>, <code>string</code>, at <code>list</code>. Sa halimbawa, ang <code>math.ugat(144)</code> ay square root ng 144.</p>
<p>Mga tuntunin sa <code>angkat</code>: (1) ang landas na walang <code>/</code> sa unahan ay hinahanap muna sa folder ng kasalukuyang file, pagkatapos sa root; (2) hindi kailangang isulat ang <code>.agila</code>; (3) isang beses lang tumatakbo ang isang module sa isang run — ang susunod na <code>angkat</code> ay nagbabalik ng parehong laman; (4) ang paikot na angkat (A → B → A) ay may malinaw na error. Naka-lock ang mga module para hindi ito mabago ng program.</p>

<h3>Classes</h3>
<p>Ang klase ay parang hulmahan. Ang <code>bagong()</code> ang nagtatakda ng unang detalye kapag gumawa ng object. Sa loob ng method, ang <code>sarili</code> ay tumutukoy sa object na ginagamit ngayon. Puwede ring magmana ng gawain ang isang klase mula sa ibang klase.</p>
<div class="doc-code" data-code='klase Tao {
  gawin bagong(pangalan, edad) {
    sarili.pangalan = pangalan
    sarili.edad = edad
  }
  gawin kumusta() {
    ibalik "Kumusta, ako si " + sarili.pangalan
  }
}
bilang t = Tao("Juan", 25)
sabihin(t.kumusta())'>klase Tao {
  gawin bagong(pangalan, edad) {
    sarili.pangalan = pangalan
    sarili.edad = edad
  }
  gawin kumusta() {
    ibalik "Kumusta, ako si " + sarili.pangalan
  }
}
bilang t = Tao("Juan", 25)
sabihin(t.kumusta())</div>

<p>Gumawa ng object sa pamamagitan ng pagtawag sa pangalan ng klase, gaya ng <code>Tao("Juan", 25)</code>. Pagkatapos, tawagin ang method gamit ang tuldok.</p>
<p>Huwag awtomatikong tinatawag ang <code>bagong</code> ng magulang. Kapag may sariling <code>bagong</code> ang anak, tawagin ito nang malinaw gamit ang <code>magulang.bagong(...)</code>:</p>
<div class="doc-code" data-code='klase Tao {
  gawin bagong(pangalan) {
    sarili.pangalan = pangalan
  }
}
klase Guro mana Tao {
  gawin bagong(pangalan, asignatura) {
    magulang.bagong(pangalan)
    sarili.asignatura = asignatura
  }
}
sabihin(Guro("Maria", "Math").pangalan)'>klase Tao {
  gawin bagong(pangalan) {
    sarili.pangalan = pangalan
  }
}
klase Guro mana Tao {
  gawin bagong(pangalan, asignatura) {
    magulang.bagong(pangalan)
    sarili.asignatura = asignatura
  }
}
sabihin(Guro("Maria", "Math").pangalan)</div>

<h3>Error Handling</h3>
<p>Kapag may problemang inaasahan, ilagay ang code sa <code>subukan</code>. Kapag nagkaroon ng error, tatakbo ang <code>hawakan</code> at makukuha mo ang detalye sa variable na nasa panaklong. Gamitin ang <code>itapon</code>/<code>sablay</code> para sadyang maglabas ng error.</p>
<div class="doc-code" data-code='subukan {
  itapon "May problema!"
} hawakan (err) {
  sabihin("Nahuli: " + err)
}'>subukan {
  itapon "May problema!"
} hawakan (err) {
  sabihin("Nahuli: " + err)
}</div>

<p>Subukan munang hulihin ang error kung may posibleng magkamali, gaya ng maling input. Hindi nito awtomatikong inaayos ang code; nagbibigay lang ito ng paraan para magpakita ng mensahe o magpatuloy nang maayos.</p>

<h3>Debugging</h3>
<p>Kapag iba ang lumabas sa inaasahan, patakbuhin nang paunti-unti at tingnan ang values:</p>
<p><strong>Pause</strong> — pahinto ang program</p>
<p><strong>Step</strong> — isang linya lang isasagawa</p>
<p><strong>Breakpoints</strong> — i-click ang line number sa gutter</p>
<p><strong>Variables</strong> — buksan ang panel para sa current values</p>

<h3>Shortcuts</h3>
<table class="ref">
<tr><td><code>Ctrl + Enter</code></td><td>Takbo</td></tr>
<tr><td><code>Ctrl + F</code></td><td>Find & Replace</td></tr>
<tr><td><code>Tab</code></td><td>Indent sa editor; autocomplete sa terminal kung naka-on</td></tr>
<tr><td><code>Escape</code></td><td>Close popups</td></tr>
</table>

<h3>Mga Dapat Tandaan</h3>
<ul>
<li><code>pili</code> ay tumatakbo lang sa <strong>unang tugmang kaso</strong>; walang tuloy-tuloy na fallthrough. Gamitin ang <code>tigil</code> para lumabas agad kung kailangan.</li>
<li>Sa loob ng <code>pili</code>, ang <code>ituloy</code> ay lumalaktaw sa natitirang bahagi ng <em>loop</em>, at ang <code>tigil</code> ay lumalabas sa <code>pili</code>.</li>
<li><code>saklaw(a, b)</code> ay kasama ang dalawang dulo. Kung mas malaki ang <code>a</code> sa <code>b</code>, walang laman ang listahan.</li>
<li>Ang <code>==</code> ay naghahambing ng laman: <code>{a: 1, b: 2} == {b: 2, a: 1}</code> ay <code>totoo</code>.</li>
<li>Ang <code>numero()</code> ay tumatanggap lang ng numero o tekstong numero. Mag-check muna ng input bago ito gamitin.</li>
</ul>

<h3>Mga Madalas Gamitin</h3>
<p>Ang built-in ay function na puwede mong gamitin agad, hindi na kailangang gumawa muna. Narito ang mas malawak na listahan; tingnan din ang mga halimbawa sa ibaba.</p>
<table class="ref">
<tr><th>Function</th><th>Ginagawa</th></tr>
<tr><td><code>sabihin(...)</code></td><td>Ipakita ang text o sagot sa terminal, tapos lumipat sa bagong linya. Kung tekstong may <code>{}</code> ang unang argumento, doon ipapasok ang mga sumusunod na value (may <code>{0}</code>, <code>{1}</code> din)</td></tr>
<tr><td><code>isulat(...)</code></td><td>Ipakita ang text sa parehong linya</td></tr>
<tr><td><code>tanong(msg)</code></td><td>Magtanong sa terminal at kunin ang sagot bilang text</td></tr>
<tr><td><code>haba(x)</code></td><td>Bilang ng letra, item, o detalye</td></tr>
<tr><td><code>uri(x)</code></td><td>Sabihin kung anong uri ng value</td></tr>
<tr><td><code>numero(x)</code>, <code>teksto(x)</code></td><td>Gawing numero o text ang value</td></tr>
<tr><td><code>saklaw(a, b)</code></td><td>Gumawa ng listahan ng mga bilang mula a hanggang b</td></tr>
<tr><td><code>ugat(x)</code>, <code>bilog(x, puwesto)</code></td><td>Square root at pag-round ng numero</td></tr>
<tr><td><code>palakas(x, y)</code></td><td>Itaas ang x sa power na y (kapareho ng <code>x ** y</code>)</td></tr>
<tr><td><code>buo(x)</code>, <code>taas_buong(x)</code>, <code>ganap(x)</code></td><td>Pababang buong numero, pataas na buong numero, at absolute value</td></tr>
<tr><td><code>pinakamaliit(...)</code>, <code>pinakamalaki(...)</code></td><td>Kunin ang pinakamababa o pinakamataas</td></tr>
<tr><td><code>kabuuan(listahan)</code>, <code>gitnang(listahan)</code></td><td>Sum at average ng mga numero</td></tr>
<tr><td><code>idagdag(listahan, x)</code>, <code>alisin(listahan, x)</code></td><td>Magdagdag o magtanggal ng item</td></tr>
<tr><td><code>mapa(listahan, gawain)</code>, <code>sala(listahan, gawain)</code>, <code>bawasan(...)</code></td><td>Baguhin, piliin, o pagsamahin ang laman ng listahan</td></tr>
<tr><td><code>hanapin(listahan, gawain)</code>, <code>lahat(...)</code>, <code>may(...)</code></td><td>Hanapin ang unang tugma; tingnan kung lahat o may isa mang tugma</td></tr>
<tr><td><code>kopya(x)</code></td><td>Malayang kopya ng listahan o object para hindi magbago ang orihinal</td></tr>
<tr><td><code>itaas(x)</code>, <code>ibaba(x)</code>, <code>putol(x, simula, dulo)</code></td><td>Baguhin ang laki ng letra o kumuha ng bahagi ng text</td></tr>
<tr><td><code>simula_ng(t, p)</code>, <code>wakas_ng(t, p)</code>, <code>hati(t, sep)</code></td><td>Tingnan ang simula o wakas ng text, at hatiin ito sa listahan</td></tr>
<tr><td><code>palitan(t, hanapin, ipalit)</code>, <code>bilangin(x, y)</code></td><td>Palitan ang lahat ng paglitaw; bilangin kung ilang beses lumitaw</td></tr>
<tr><td><code>hanap(text, hinahanap)</code>, <code>taglay(text, bahagi)</code></td><td>Hanapin o tingnan kung may laman ang text/listahan</td></tr>
<tr><td><code>ayos(listahan)</code>, <code>baligtad(x)</code>, <code>dugtong(listahan, pagitan)</code></td><td>Ayusin, baligtarin, o pagdugtungin</td></tr>
<tr><td><code>angkat(path)</code></td><td>Gamitin ang module o project file</td></tr>
<tr><td><code>sapalaran(a, b)</code></td><td>Pumili ng random na numero</td></tr>
<tr><td><code>oras()</code>, <code>petsa()</code></td><td>Kunin ang oras o petsa ngayon</td></tr>
<tr><td><code>hintay(ms)</code></td><td>Maghintay ng ilang millisecond bago magpatuloy</td></tr>
</table>

<h3>Kapag may error: mabilis na checklist</h3>
<ul>
<li>Tingnan kung magkatugma ang bawat <code>( )</code>, <code>{ }</code>, at <code>[ ]</code>.</li>
<li>Siguraduhing pareho ang spelling ng variable sa paggawa at paggamit.</li>
<li>Gumamit ng panipi sa text: <code>"Kumusta"</code>.</li>
<li>Sa paghahambing gamitin ang <code>==</code>; ang <code>=</code> ay para maglagay o magpalit ng value.</li>
<li>Sa listahan, nagsisimula sa <code>0</code> ang unang puwesto.</li>
<li>Basahin ang mensahe sa terminal; madalas nitong sinasabi kung anong linya o value ang may problema.</li>
</ul>
<p>Hindi kailangang kabisaduhin lahat. Magsimula sa <strong>sabihin → variable → kung → loop → function</strong>. Kapag may gustong subukan, buksan ang <strong>Mga Keyword</strong>, <strong>Mga Halimbawa</strong>, <strong>Lessons</strong>, o <strong>Challenges</strong> sa menu.</p>

<p style="margin-top:20px;text-align:center;color:var(--muted);font-size:11.5px;">
<strong>AGILA</strong> — Programming sa Filipino<br><i>I-click ang code block para kopyahin.</i>
</p>`;
}

/* ---- Plain-language keyword guide ---- */
function keywordCategory(entry){
  const words = entry.words;
  if (words.some(w => ['bilang','lagay','totoo','oo','mali','wala'].includes(w))) return 'Value at Pangalan';
  if (words.some(w => ['habang','para','bawat','sa','tigil','hinto','ituloy','tuloy','paulit','ulit'].includes(w))) return 'Pag-uulit';
  if (words.some(w => ['gawin','gawain','ibalik','balik','klase','mana','mula','bagong','sarili','magulang'].includes(w))) return 'Gawain at Klase';
  if (words.some(w => ['angkat'].includes(w))) return 'Modulo';
  if (words.some(w => ['subukan','hawakan','salo','itapon','sablay'].includes(w))) return 'Paghawak ng Error';
  if (words.some(w => ['kung','kundi','at','&&','o','||','hindi','!','pili','pumili','kaso','kapag','iba'].includes(w))) return 'Pagpili at Kondisyon';
  return 'Iba pa';
}
function renderKeywordGuide(){
  const groups = ['Lahat','Value at Pangalan','Pagpili at Kondisyon','Pag-uulit','Gawain at Klase','Modulo','Paghawak ng Error'];
  elDrawerBody.innerHTML = `<p><strong>Keyword</strong> ang salitang may espesyal na gamit sa AGILA. Sa bawat card, unang salita ang pangunahing anyo; ang kasunod ay mas madaling alias o katumbas na simbolo kung mayroon. Hanapin ayon sa salita o paliwanag, o pumili ng grupo.</p>
    <div class="example-controls keyword-controls">
      <input id="keywordSearch" type="search" placeholder="Hanapin ang keyword…" aria-label="Hanapin ang keyword">
      <select id="keywordGroup" aria-label="Pumili ng grupo">${groups.map(group => `<option value="${esc(group)}">${esc(group)}</option>`).join('')}</select>
    </div>
    <div class="keyword-result-count" id="keywordResultCount" aria-live="polite"></div>
    <div id="keywordList">${KEYWORD_GUIDE.map((entry,index) => {
      const group = keywordCategory(entry);
      const search = (entry.words.join(' ')+' '+entry.meaning+' '+entry.example+' '+group).toLowerCase();
      return `<article class="keyword-card" data-group="${esc(group)}" data-search="${esc(search)}" data-example="${esc(entry.example)}">
        <div class="keyword-card-head"><div class="keyword-words">${entry.words.map((word,i) => `${i===1?`<span class="keyword-alias-label">o ${/^[A-Za-z_]/.test(word)?'alias':'simbolo'}</span>`:''}<code>${esc(word)}</code>`).join(' ')}</div><span class="keyword-group-tag">${esc(group)}</span></div>
        <p>${esc(entry.meaning)}</p>
        <pre><code>${esc(entry.example)}</code></pre>
        <button class="keyword-copy" type="button" data-keyword-copy="${index}">Kopyahin ang halimbawa</button>
      </article>`;
    }).join('')}</div>`;
  const searchInput = document.getElementById('keywordSearch');
  const groupSelect = document.getElementById('keywordGroup');
  const count = document.getElementById('keywordResultCount');
  const filter = () => {
    const q = searchInput.value.trim().toLowerCase(), group = groupSelect.value;
    let shown = 0;
    elDrawerBody.querySelectorAll('.keyword-card').forEach(card => {
      const visible = (!q || card.dataset.search.includes(q)) && (group === 'Lahat' || card.dataset.group === group);
      card.hidden = !visible;
      if (visible) shown++;
    });
    count.textContent = `${shown} sa ${KEYWORD_GUIDE.length} paliwanag`;
  };
  searchInput.addEventListener('input', filter);
  groupSelect.addEventListener('change', filter);
  filter();
  elDrawerBody.querySelectorAll('[data-keyword-copy]').forEach(button => button.addEventListener('click', async () => {
    const example = button.closest('.keyword-card').dataset.example;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Hindi available ang clipboard.');
      await navigator.clipboard.writeText(example);
      button.textContent = 'Nakopya!';
      setTimeout(() => { if (button.isConnected) button.textContent = 'Kopyahin ang halimbawa'; }, 1200);
    } catch { button.textContent = 'Hindi makopya'; }
  }));
}

/* ---- Examples ---- */


function applyExampleFilters(){
  const search = (document.getElementById('exampleSearch')?.value || '').trim().toLowerCase();
  const selectedLevel = document.getElementById('exampleLevelFilter')?.value || 'all';
  document.querySelectorAll('.example-level').forEach(section => {
    let visible = 0;
    section.querySelectorAll('.ex-card').forEach(card => {
      const text = (card.textContent || '').toLowerCase();
      const show = (selectedLevel === 'all' || card.dataset.level === selectedLevel) && text.includes(search);
      card.hidden = !show;
      if (show) visible++;
    });
    section.hidden = visible === 0;
    const count = section.querySelector('.example-count');
    if (count) count.textContent = visible + ' shown';
  });
}
function renderExamples(){
  elDrawerBody.innerHTML = `
    <p>Pumili ng level o hanapin ang topic. I-click ang example para buksan ito sa editor.</p>
    <div class="example-controls">
      <input id="exampleSearch" type="search" placeholder="Hanapin: loops, lists, functions…" aria-label="Search examples">
      <select id="exampleLevelFilter" aria-label="Filter examples by level">
        <option value="all">All levels</option>
        <option value="beginner">Beginner</option>
        <option value="intermediate">Intermediate</option>
        <option value="advanced">Advanced</option>
      </select>
    </div>
    <div id="exampleSections">${EXAMPLE_LEVELS.map(level => {
      const examples = EXAMPLES.filter(ex => ex.level === level.id);
      return `<section class="example-level" data-level="${level.id}">
        <h3>${esc(level.title)} <span class="ir-type example-count">${examples.length} shown</span></h3>
        <p>${esc(level.desc)}</p>
        <div class="example-level-list">${examples.map(ex => {
          const dl = { easy:'Easy', mid:'Mid', hard:'Hard' }[ex.diff];
          return `<div class="ex-card" data-id="${ex.id}" data-level="${ex.level}" role="button" tabindex="0">
            <div class="ex-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16,18 22,12 16,6"/><polyline points="8,6 2,12 8,18"/></svg></div>
            <div style="flex:1;min-width:0;">
              <h4>${esc(ex.title)} <span class="diff-badge diff-${ex.diff}">${dl}</span></h4>
              <p>${esc(ex.desc)}</p>
            </div>
          </div>`;
        }).join('')}</div>
      </section>`;
    }).join('')}</div>`;
  document.getElementById('exampleSearch').addEventListener('input', applyExampleFilters);
  document.getElementById('exampleLevelFilter').addEventListener('change', applyExampleFilters);
}

/* ---- Guided lessons ---- */
function loadLesson(id){
  const lesson = LESSONS.find(item => item.id === id);
  if (!lesson) return;
  elCode.value = lesson.code;
  refreshEditor();
  if (state.currentFile) VFS.write(state.currentFile, elCode.value);
  saveState();
  maybeAutoCloseSidebar();
  termClear(); termWriteOk('Na-load ang lesson: ' + lesson.title);
  termWriteSys('Basahin ang goal, baguhin ang code, at pindutin ang Takbo.');
}
const LESSON_KEY = 'agila-lesson-progress-v1';
/* Hints stay open while the drawer is re-rendered in this session. */
const openLessonHints = new Set();
function getCompletedLessons(){
  try {
    const value = JSON.parse(safeGetItem(LESSON_KEY) || '[]');
    return Array.isArray(value) ? value.filter(id => LESSONS.some(lesson => lesson.id === id)) : [];
  } catch { return []; }
}
function toggleLessonDone(id){
  const completed = new Set(getCompletedLessons());
  if (completed.has(id)) completed.delete(id); else completed.add(id);
  if (!safeSetItem(LESSON_KEY, JSON.stringify([...completed]))){
    termWriteErr('Hindi ma-save ang progress ng lessons — puno o naka-disable ang storage.');
  }
  return completed;
}
function renderLessons(){
  const completed = new Set(getCompletedLessons());
  elDrawerBody.innerHTML = `<p>Mga maikling lesson na puwede mong buksan at baguhin sa editor. Kapag nasubukan mo na ang isang lesson, markahan itong tapos para maalala ng app ang progress mo.</p>
    <div class="goal-box">Natapos: <strong>${completed.size} / ${LESSONS.length}</strong>. Ang code ng bawat lesson ay may <code>// Ipakita ang:</code> na linyang nagsasabi kung ano ang inaasahang output.</div>
    ${LESSONS.map(lesson => `<article class="learning-card" data-lesson-card="${lesson.id}">
      <span class="diff-badge diff-${lesson.level==='Beginner'?'easy':'mid'}">${lesson.level}</span>
      <h4>${esc(lesson.title)} ${completed.has(lesson.id) ? '<span class="ir-type">Tapos na</span>' : ''}</h4>
      <p>${esc(lesson.goal)}</p>
      <details data-lesson-hint="${lesson.id}"${openLessonHints.has(lesson.id) ? ' open' : ''}><summary class="lesson-hint">Hint</summary><p>${esc(lesson.hint)}</p></details>
      <div class="learning-actions">
        <button class="btn lesson-open" data-lesson-open="${lesson.id}">Buksan sa editor</button>
        <button class="btn lesson-done" data-lesson-done="${lesson.id}">${completed.has(lesson.id) ? 'Alisin ang marka' : 'Markahan na tapos'}</button>
      </div>
    </article>`).join('')}`;
  elDrawerBody.querySelectorAll('details[data-lesson-hint]').forEach(details => {
    details.addEventListener('toggle', () => {
      const id = details.dataset.lessonHint;
      if (details.open) openLessonHints.add(id); else openLessonHints.delete(id);
    });
  });
}

/* ---- Challenges ---- */
const CHALLENGE_KEY = 'agila-challenge-progress-v1';
let activeChallengeId = null;
function getCompletedChallenges(){
  try { const value = JSON.parse(safeGetItem(CHALLENGE_KEY) || '[]'); return Array.isArray(value) ? value.filter(id => CHALLENGES.some(c => c.id === id)) : []; }
  catch { return []; }
}
function saveCompletedChallenge(id){
  const completed = new Set(getCompletedChallenges());
  completed.add(id);
  if (!safeSetItem(CHALLENGE_KEY, JSON.stringify([...completed]))){
    termWriteErr('Hindi ma-save ang progress ng challenges — puno o naka-disable ang storage.');
  }
}
function renderChallenges(){
  const completed = new Set(getCompletedChallenges());
  elDrawerBody.innerHTML = `<p><strong>Paano gamitin:</strong> Pindutin ang Start para ilagay ang starter code sa editor. Ayusin o dagdagan ang code, saka pindutin ang Takbo para makita ang sagot sa terminal sa ibaba. Kapag handa na, pindutin ang Check code.</p><div class="goal-box"><code>sabihin("Hi!")</code> ang paraan ng AGILA para magpakita ng text o sagot sa terminal. Ang terminal ay ang output panel sa ibaba ng editor.</div>
    <div class="goal-box" id="challengeProgress">Natapos: <strong>${completed.size} / ${CHALLENGES.length}</strong>. Walang input na kailangan sa mga challenge na ito.</div>
    <button class="btn" data-challenge-reset style="width:100%;margin-bottom:12px;">I-reset ang progress ng challenges</button>
    ${CHALLENGES.map(challenge => `<article class="challenge-card" data-challenge-card="${challenge.id}">
      <span class="diff-badge diff-${challenge.level==='Beginner'?'easy':challenge.level==='Intermediate'?'mid':'hard'}">${challenge.level}</span>
      <h4>${esc(challenge.title)} ${completed.has(challenge.id)?'<span class="ir-type">Done</span>':''}</h4>
      <p>${esc(challenge.task)}</p>
      <details><summary class="lesson-hint">Hint</summary><p>${esc(challenge.hint)}</p></details>
      <div class="challenge-actions">
        <button class="btn" data-challenge-load="${challenge.id}">Start / Load starter</button>
        <button class="btn btn-run" data-challenge-check="${challenge.id}">Check code</button>
      </div>
      <div class="challenge-feedback" id="feedback-${challenge.id}" aria-live="polite"></div>
    </article>`).join('')}`;
}
async function checkChallenge(id){
  const challenge = CHALLENGES.find(item => item.id === id);
  const feedback = document.getElementById('feedback-' + id);
  if (!challenge || !feedback) return;
  if (RUNNING){ feedback.className='challenge-feedback fail'; feedback.textContent='May tumatakbo pang program. Hintayin itong matapos.'; return; }
  activeChallengeId = id;
  feedback.className = 'challenge-feedback';
  feedback.textContent = 'Sinusuri ang output…';
  const result = await runProgram({ captureOutput:true });
  if (!result){ feedback.className='challenge-feedback fail'; feedback.textContent='Hindi nagsimula ang run. Subukan ulit.'; return; }
  if (result.error){ feedback.className='challenge-feedback fail'; feedback.textContent='May error sa code. Tingnan ang terminal at ayusin muna.'; return; }
  if (result.output === challenge.expected){
    saveCompletedChallenge(id);
    feedback.className = 'challenge-feedback pass';
    feedback.textContent = 'Tama! Sakto ang output. Nice work!';
    const total = getCompletedChallenges().length;
    // Target the progress box by id: the first .goal-box is the sabihin("Hi!") tip.
    const summary = document.getElementById('challengeProgress');
    if (summary) summary.innerHTML = `Natapos: <strong>${total} / ${CHALLENGES.length}</strong>. Good job!`;
    const title = feedback.closest('.challenge-card')?.querySelector('h4');
    if (title && !title.querySelector('.ir-type')){
      const done = document.createElement('span');
      done.className = 'ir-type';
      done.textContent = 'Done';
      title.append(' ', done);
    }
  } else {
    feedback.className = 'challenge-feedback fail';
    feedback.textContent = 'Hindi pa tugma.';
    const detail = describeOutputDiff(challenge.expected, result.output || '');
    if (detail){
      const pre = document.createElement('pre');
      pre.className = 'challenge-diff';
      pre.textContent = detail;
      feedback.appendChild(pre);
    }
  }
}

/* Show the first line that differs so "hindi pa tugma" is actionable. */
function describeOutputDiff(expected, actual){
  const expectedLines = expected.split('\n');
  const actualLines = actual.split('\n');
  const max = Math.max(expectedLines.length, actualLines.length);
  for (let i = 0; i < max; i++){
    const want = expectedLines[i];
    const got = actualLines[i];
    if (want === got) continue;
    if (want === undefined) return `Sobra ang output sa linya ${i + 1}: "${got}"`;
    if (got === undefined) return `Kulang ang output — inaasahan sa linya ${i + 1}: "${want}"`;
    return `Inaasahan (linya ${i + 1}): "${want}"\nNakuha:              "${got}"`;
  }
  return 'Magkapareho ang mga linya — tingnan ang mga puwang o newline.';
}

/* ---- Settings ---- */
function renderSettings(){
  const themes = [
    { id:'madilim', name:'Madilim', swatch:'#0b0f16' },
    { id:'maliwanag', name:'Maliwanag', swatch:'#f3f6fa' },
    { id:'dagat', name:'Dagat', swatch:'#071a24' },
    { id:'gubat', name:'Gubat', swatch:'#0d1410' },
  ];
  const themeHtml = themes.map(t => `<button class="theme-btn ${state.theme===t.id?'active':''}" data-theme="${t.id}"><span class="swatch" style="background:${t.swatch};"></span><span>${t.name}</span></button>`).join('');
  const fonts = [
    ['ui-monospace, "Cascadia Code", "Fira Code", Menlo, Consolas, monospace', 'Monospace (default)'],
    ['"Cascadia Code", monospace', 'Cascadia Code'],
    ['"Fira Code", monospace', 'Fira Code'],
    ['"JetBrains Mono", monospace', 'JetBrains Mono'],
    ['Consolas, monospace', 'Consolas'],
    ['Menlo, monospace', 'Menlo'],
    ['"Courier New", monospace', 'Courier New'],
  ];
  const fontHtml = fonts.map(([v, l]) => `<option value="${esc(v)}" ${state.fontFamily===v?'selected':''}>${esc(l)}</option>`).join('');
  elDrawerBody.innerHTML = `
    <div class="set-group">
      <label class="set-label">Tema ng Kulay</label>
      <div class="theme-grid">${themeHtml}</div>
    </div>
    <div class="set-group">
      <label class="set-label">Laki ng Letra <span id="fsVal">${state.fontSize}px</span></label>
      <input type="range" id="setFontSize" min="11" max="24" step="1" value="${state.fontSize}">
    </div>
    <div class="set-group">
      <label class="set-label">Lapad ng Indent <span id="tsVal">${state.tabSize} spaces</span></label>
      <input type="range" id="setTabSize" min="2" max="8" step="2" value="${state.tabSize}">
    </div>
    <div class="set-group">
      <label class="set-label">Font Family</label>
      <select id="setFontFamily">${fontHtml}</select>
    </div>
    <div class="set-group">
      <label class="set-label">Options</label>
      <div class="switch-row"><span>Show line numbers</span><div class="switch ${state.showGutter?'on':''}" id="setGutter" role="switch" tabindex="0" aria-label="Show line numbers" aria-checked="${state.showGutter}"></div></div>
      <div class="switch-row"><span>Auto-run kapag nag-type</span><div class="switch ${state.autoRun?'on':''}" id="setAutoRun" role="switch" tabindex="0" aria-label="Auto-run kapag nag-type" aria-checked="${state.autoRun}"></div></div>
      <div class="switch-row"><span>Auto-close side panel pagkatapos pumili</span><div class="switch ${state.autoCloseSidebar?'on':''}" id="setAutoCloseSidebar" role="switch" tabindex="0" aria-label="Auto-close side panel pagkatapos pumili" aria-checked="${state.autoCloseSidebar}"></div></div>
      <div class="switch-row"><span>Terminal Tab autocomplete</span><div class="switch ${state.tabAutocomplete?'on':''}" id="setTabAutocomplete" role="switch" tabindex="0" aria-label="Terminal Tab autocomplete" aria-checked="${state.tabAutocomplete}"></div></div>
    </div>
    <div class="set-group">
      <label class="set-label">Data Management</label>
      <button class="btn" id="setExportProject" style="width:100%;margin-bottom:8px;">I-download ang buong project (backup)</button>
      <button class="btn" id="setImportProject" style="width:100%;margin-bottom:8px;">Mag-import ng project backup</button>
      <button class="btn" id="setResetCode" style="width:100%;margin-bottom:8px;">Ibalik ang original na code</button>
      <button class="btn" id="setResetVFS" style="width:100%;margin-bottom:8px;">I-reset ang file system</button>
      <button class="btn" id="setResetAll" style="width:100%;">I-reset lahat</button>
    </div>
    <p style="font-size:11px;color:var(--muted);margin-top:20px;line-height:1.7;">
      Auto-save ang lahat ng settings at files sa browser. Kapag puno ang storage, lalabas ang babala at hindi na mag-save — mag-download ng backup. Kapag naka-on ang Terminal Tab autocomplete, pindutin ang Tab para kumpletuhin ang command o path.
    </p>
  `;
  elDrawerBody.querySelectorAll('.theme-btn').forEach(btn => {
    btn.addEventListener('click', () => { state.theme = btn.dataset.theme; applySettings(); renderSettings(); saveState(); });
  });
  const fs = document.getElementById('setFontSize');
  fs.addEventListener('input', () => { state.fontSize = Number(fs.value); document.getElementById('fsVal').textContent = state.fontSize + 'px'; applySettings(); saveState(); });
  const ts = document.getElementById('setTabSize');
  ts.addEventListener('input', () => { state.tabSize = Number(ts.value); document.getElementById('tsVal').textContent = state.tabSize + ' spaces'; applySettings(); saveState(); });
  const ff = document.getElementById('setFontFamily');
  ff.addEventListener('change', () => { state.fontFamily = ff.value; applySettings(); saveState(); });
  const gutterSwitch = document.getElementById('setGutter');
  gutterSwitch.addEventListener('click', function(){ state.showGutter = !state.showGutter; this.classList.toggle('on', state.showGutter); this.setAttribute('aria-checked', String(state.showGutter)); applySettings(); saveState(); });
  const autoRunSwitch = document.getElementById('setAutoRun');
  autoRunSwitch.addEventListener('click', function(){ state.autoRun = !state.autoRun; this.classList.toggle('on', state.autoRun); this.setAttribute('aria-checked', String(state.autoRun)); saveState(); });
  for (const control of [gutterSwitch, autoRunSwitch, document.getElementById('setAutoCloseSidebar')]){
    control.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); control.click(); } });
  }
  document.getElementById('setAutoCloseSidebar').addEventListener('click', function(){
    state.autoCloseSidebar = !state.autoCloseSidebar;
    this.classList.toggle('on', state.autoCloseSidebar);
    this.setAttribute('aria-checked', String(state.autoCloseSidebar));
    saveState();
  });
  const tabAutocompleteSwitch = document.getElementById('setTabAutocomplete');
  const toggleTabAutocomplete = () => {
    state.tabAutocomplete = !state.tabAutocomplete;
    tabAutocompleteSwitch.classList.toggle('on', state.tabAutocomplete);
    tabAutocompleteSwitch.setAttribute('aria-checked', String(state.tabAutocomplete));
    saveState();
  };
  tabAutocompleteSwitch.addEventListener('click', toggleTabAutocomplete);
  tabAutocompleteSwitch.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); toggleTabAutocomplete(); } });
  document.getElementById('setExportProject').addEventListener('click', exportProject);
  document.getElementById('setImportProject').addEventListener('click', () => {
    if (confirm('Papalitan ng backup ang lahat ng files ngayon. Magpatuloy?')) importProject();
  });
  document.getElementById('setResetCode').addEventListener('click', () => {
    if (confirm('Ibalik ang original na code?')){
      elCode.value = DEFAULT_CODE;
      if (state.currentFile) VFS.write(state.currentFile, DEFAULT_CODE);
      refreshEditor(); saveState();
      termClear(); termWriteOk('Naibalik ang original na code.');
    }
  });
  document.getElementById('setResetVFS').addEventListener('click', () => {
    if (confirm('I-reset lahat ng files?')){
      VFS.tree = { name:'', type:'folder', children:[] };
      VFS.createFile('/main.agila', DEFAULT_CODE);
      VFS.createFolder('/lib');
      VFS.createFile('/lib/helper.agila', 'gawin doble(x) { ibalik x * 2 }\ngawin kumusta(sino) { ibalik "Kumusta, " + sino + "!" }\n');
      state.currentFile = '/main.agila';
      elCode.value = DEFAULT_CODE;
      state.openFiles = ['/main.agila'];
      renderFileTabs();
      refreshEditor(); saveState();
      termClear(); termWriteOk('Na-reset ang file system.');
    }
  });
  document.getElementById('setResetAll').addEventListener('click', () => {
    if (confirm('I-reset lahat?')){
      for (const key of [STORAGE_KEY, VFS_KEY, SLOTS_KEY, CHALLENGE_KEY, LESSON_KEY, VFS_BACKUP_KEY]) safeRemoveItem(key);
      location.reload();
    }
  });
}

/* ---- About ---- */
function renderAbout(){
  elDrawerBody.innerHTML = `
    <div class="about-flag"></div>
    <h3>AGILA — Programming sa Filipino</h3>
    <div class="goal-box">
      <p><strong>Ang AGILA ay coding practice app na tumatakbo sa browser.</strong> Filipino ang karamihan sa keywords nito para mas madaling subukan ang coding basics. Galing ang pangalan sa agila ng Pilipinas.</p>
      <p>Puwede kang magsulat ng code, patakbuhin ito, tingnan ang output, at ayusin ang errors sa iisang page.</p>
    </div>
    <h3>Ano ang Meron</h3>
    <ul>
      <li><strong>Code editor:</strong> kulay sa code, auto-indent, autocomplete, find/replace, at line numbers.</li>
      <li><strong>Programming basics:</strong> variables, conditions, loops, functions, lists, objects, classes, at error handling.</li>
      <li><strong>Built-in helpers:</strong> math, text, lists, random numbers, date/time, at input.</li>
      <li><strong>Practice tools:</strong> searchable keyword guide, examples by level, guided lessons, checked challenges, multiple file tabs, terminal commands, Tab autocomplete setting, pause/step, breakpoints, at variable viewer.</li>
      <li><strong>Local files:</strong> virtual file explorer, save slots, at browser auto-save.</li>
    </ul>
    <h3>Saan Naka-save ang Code</h3>
    <div class="goal-box">
      <p>Iniimbak ng browser sa local storage ang code, files, settings, at save slots mo. Hindi nagpapadala ang app ng code sa external API o analytics service.</p>
      <p>Kapag nag-clear ka ng browser data, puwedeng mabura ang gawa mo. I-download o gumawa ng backup kung mahalaga ito. Ang website host ay maaari pa ring makakita ng karaniwang request kapag binuksan mo ang page.</p>
    </div>
    <h3>Mga Limitasyon</h3>
    <ul>
      <li>Para ito sa practice, hindi sa pagpapatakbo ng importanteng production software.</li>
      <li>Sariling language ang AGILA; hindi pareho ang lahat ng rules nito sa Python o JavaScript.</li>
      <li>Hindi ito security sandbox. Huwag magpatakbo ng code na hindi mo pinagkakatiwalaan sa sensitibong device.</li>
      <li>Maaaring may bugs o features na hindi pa kumpleto.</li>
    </ul>
    <h3>Mga Gusto Pang Idagdag</h3>
    <p>Mas maraming lessons, mas malinaw na Filipino docs, dagdag na tests, mas maayos na paggamit sa phone, at feedback mula sa students at teachers.</p>
    <h3>Project Info</h3>
    <table class="ref">
      <tr><td><strong>Pangalan</strong></td><td>AGILA — Programming sa Filipino</td></tr>
      <tr><td><strong>Version</strong></td><td>3.1.0</td></tr>
      <tr><td><strong>Gamit</strong></td><td>Pag-aaral at practice</td></tr>
      <tr><td><strong>Tech</strong></td><td>HTML, CSS, JavaScript</td></tr>
      <tr><td><strong>License</strong></td><td>MIT — gamitin, baguhin, at ibahagi nang libre; huwag lang alisin ang copyright notice</td></tr>
      <tr><td><strong>Status</strong></td><td>Learning prototype; subukan muna bago asahan</td></tr>
    </table>
    <p style="margin-top:22px;text-align:center;font-size:12px;color:var(--muted);line-height:1.7;">
      <strong>Matuto, mag-try, at mag-debug.</strong><br>
      <i>Mabuhay ang Pilipinas!</i>
    </p>`;
}

/* ============================================================================
   CONTEXT MENU
   ============================================================================ */
function closeContextMenu(){ document.querySelectorAll('.context-menu').forEach(m => m.remove()); }

function showContextMenu(x, y, items){
  closeContextMenu();
  const menu = document.createElement('div');
  menu.className = 'context-menu';
  menu.style.left = x + 'px';
  menu.style.top = y + 'px';
  menu.innerHTML = items.map(item => {
    if (item.separator) return '<div class="ctx-sep"></div>';
    if (item.label) return `<div class="ctx-label">${esc(item.label)}</div>`;
    return `<button class="ctx-item ${item.disabled ? 'disabled' : ''} ${item.danger ? 'danger' : ''}" data-action="${item.id || ''}">${item.icon || ''}<span>${esc(item.text)}</span></button>`;
  }).join('');
  document.body.appendChild(menu);
  menu.addEventListener('click', e => {
    const btn = e.target.closest('.ctx-item');
    if (!btn || btn.classList.contains('disabled')) return;
    const item = items.find(i => i.id === btn.dataset.action);
    if (item && item.action) item.action();
    closeContextMenu();
  });
  const rect = menu.getBoundingClientRect();
  if (rect.right > window.innerWidth) menu.style.left = (x - rect.width) + 'px';
  if (rect.bottom > window.innerHeight) menu.style.top = (y - rect.height) + 'px';
}

document.addEventListener('contextmenu', (e) => {
  const target = e.target;
  if (target.closest('#fileTree')){
    e.preventDefault();
    const node = target.closest('.file-node');
    if (node) { const path = node.dataset.path; const isFolder = node.classList.contains('folder'); showFileMenu(e.clientX, e.clientY, path, isFolder); }
    else showFileMenu(e.clientX, e.clientY, '/', true);
    return;
  }
  if (target === elCode || target.closest('.code-area')){ e.preventDefault(); showEditorMenu(e.clientX, e.clientY); return; }
  if (target === elTermOut || target.closest('#terminalPane')){ e.preventDefault(); showTermMenu(e.clientX, e.clientY); return; }
  // Docs, lessons and the rest keep the browser's own menu (copy, translate, inspect).
});

function pathIsInside(path, root){ return path === root || path.startsWith(root.replace(/\/$/, '') + '/'); }
function renameCurrentPath(oldPath, newPath){
  if (state.currentFile && pathIsInside(state.currentFile, oldPath)) {
    state.currentFile = newPath + state.currentFile.slice(oldPath.length);
  }
  if (Array.isArray(state.openFiles)) state.openFiles = state.openFiles.map(path => pathIsInside(path, oldPath) ? newPath + path.slice(oldPath.length) : path);
  renderFileTabs();
  if (explorerTargetFolder && pathIsInside(explorerTargetFolder, oldPath)){
    explorerTargetFolder = newPath + explorerTargetFolder.slice(oldPath.length);
  }
  if (VFS.clipboard && pathIsInside(VFS.clipboard.path, oldPath)){
    VFS.clipboard.path = newPath + VFS.clipboard.path.slice(oldPath.length);
    const updated = VFS.find(VFS.clipboard.path);
    if (updated) VFS.clipboard.node = VFS.copyNode(updated);
  }
}
function switchToMainFile(){
  if (VFS.read('/main.agila') === null) VFS.createFile('/main.agila', DEFAULT_CODE);
  state.currentFile = '/main.agila';
  if (!Array.isArray(state.openFiles)) state.openFiles = [];
  if (!state.openFiles.includes('/main.agila')) state.openFiles.push('/main.agila');
  explorerTargetFolder = null;
  elCode.value = VFS.read(state.currentFile) ?? DEFAULT_CODE;
  renderFileTabs();
  refreshEditor(); clearErrorOverlay();
}

function showFileMenu(x, y, path, isFolder){
  const items = [];
  items.push({ label: path });
  if (isFolder){
    items.push({ id:'newfile', text:'Bagong File', icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg>',
      action: async () => {
        const name = await askText({ title: 'Pangalan ng bagong file', placeholder: 'halimbawa: test.agila' });
        if (!name) return;
        const base = path === '/' ? '/' : path + '/';
        if (!VFS.createFile(base + name, '')) termWriteErr('Hindi nagawa — baka may existing na.');
        else { saveState(); renderExplorer(); }
      } });
    items.push({ id:'newfolder', text:'Bagong Folder', icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>',
      action: async () => {
        const name = await askText({ title: 'Pangalan ng bagong folder', placeholder: 'halimbawa: mga-gawain' });
        if (!name) return;
        const base = path === '/' ? '/' : path + '/';
        if (!VFS.createFolder(base + name)) termWriteErr('Hindi nagawa — baka may existing na.');
        else { saveState(); renderExplorer(); }
      } });
    if (VFS.clipboard) items.push({ id:'paste', text:'I-paste dito', action: () => { pasteInto(path); } });
  } else {
    items.push({ id:'open', text:'Buksan', action: () => { openFile(path); renderExplorer(); } });
  }
  items.push({ separator: true });
  if (!isFolder || path !== '/'){
    items.push({ id:'rename', text:'Palitan ang Pangalan', action: async () => {
      const old = VFS.basename(path);
      const nn = await askText({ title: 'Bagong pangalan', value: old });
      if (nn && nn !== old){
        const parentPath = path.slice(0, path.lastIndexOf('/')) || '/';
        const newPath = (parentPath === '/' ? '/' : parentPath + '/') + nn;
        if (!VFS.rename(path, nn)) termWriteErr('Hindi nagawa — pangalan o target ay hindi valid.');
        else { renameCurrentPath(path, newPath); saveState(); renderExplorer(); }
      }
    } });
    items.push({ id:'cut', text:'Cut', action: () => { const node = VFS.find(path); if (node){ if (pathIsInside(state.currentFile || '', path)) VFS.write(state.currentFile, elCode.value); VFS.clipboard = { path, node: VFS.copyNode(node), cut: true }; saveState(); termWriteSys('Na-cut: ' + path); } } });
    items.push({ id:'copy', text:'Kopyahin', action: () => { const node = VFS.find(path); if (node){ if (pathIsInside(state.currentFile || '', path)) VFS.write(state.currentFile, elCode.value); VFS.clipboard = { path, node: VFS.copyNode(node), cut: false }; termWriteSys('Nakopya: ' + path); } } });
    items.push({ separator: true });
    items.push({ id:'delete', text:'Burahin', danger: true, action: () => {
      if (confirm('Burahin ang "' + path + '"?')){
        const removesCurrent = pathIsInside(state.currentFile || '', path);
        if (explorerTargetFolder && pathIsInside(explorerTargetFolder, path)) explorerTargetFolder = null;
        if (VFS.clipboard?.cut && pathIsInside(VFS.clipboard.path, path)) VFS.clipboard = null;
        VFS.remove(path);
        if (Array.isArray(state.openFiles)) state.openFiles = state.openFiles.filter(openPath => !pathIsInside(openPath, path));
        if (removesCurrent) switchToMainFile();
        else renderFileTabs();
        saveState(); renderExplorer();
      }
    } });
  }
  showContextMenu(x, y, items);
}
function pasteInto(folderPath){
  if (!VFS.clipboard) return;
  const cb = VFS.clipboard;
  if (cb.node.type === 'folder' && pathIsInside(folderPath, cb.path)){
    termWriteErr('Hindi puwedeng ilagay ang folder sa loob mismo nito.');
    return;
  }
  const name = cb.node.name;
  const dest = (folderPath === '/' ? '/' : folderPath + '/') + name;
  if (VFS.find(dest)){ termWriteErr('May existing na: ' + dest); return; }
  const parent = VFS.parent(dest);
  if (!parent || parent.type !== 'folder'){ termWriteErr('Hindi valid target.'); return; }
  parent.children.push(VFS.copyNode(cb.node));
  if (cb.cut) {
    if (pathIsInside(state.currentFile || '', cb.path)) renameCurrentPath(cb.path, dest);
    VFS.remove(cb.path); VFS.clipboard = null;
  }
  saveState(); renderExplorer();
}

async function copySelection(){
  const selected = elCode.value.slice(elCode.selectionStart, elCode.selectionEnd);
  if (!selected) return false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText){ await navigator.clipboard.writeText(selected); return true; }
  } catch {}
  elCode.focus();
  return document.execCommand('copy');
}
async function pasteIntoEditor(){
  try {
    if (!navigator.clipboard || !navigator.clipboard.readText) throw new Error('Hindi available ang clipboard sa browser na ito.');
    const text = await navigator.clipboard.readText();
    if (!text) return;
    replaceEditorRange(elCode.selectionStart, elCode.selectionEnd, text);
  } catch (err){
    termWriteErr('Hindi makapag-paste: ' + (err && err.message ? err.message : err) + '. Gamitin ang Ctrl+V.');
  }
}
function showEditorMenu(x, y){
  showContextMenu(x, y, [
    { label: 'Editor' },
    { id:'cut', text:'Cut', action: async () => { if (await copySelection()) replaceEditorRange(elCode.selectionStart, elCode.selectionEnd, ''); } },
    { id:'copy', text:'Copy', action: copySelection },
    { id:'paste', text:'Paste', action: pasteIntoEditor },
    { separator: true },
    { id:'find', text:'Find & Replace (Ctrl+F)', action: openFind },
    { id:'run', text:'Takbo (Ctrl+Enter)', action: runProgram },
    { separator: true },
    { id:'selectall', text:'Select All', action: () => { elCode.focus(); elCode.select(); } },
  ]);
}
function showTermMenu(x, y){
  showContextMenu(x, y, [
    { label: 'Terminal' },
    { id:'focus', text:'Focus command line', action: () => elTermInput.focus() },
    { id:'help', text:'Type help', action: () => { elTermInput.value = 'help'; elTermInput.focus(); } },
  ]);
}
function showDefaultMenu(x, y){
  showContextMenu(x, y, [
    { label: 'AGILA' },
    { id:'run', text:'Takbo', action: runProgram },
    { id:'save', text:'Save to device', action: () => runTerminalCommand('save') },
    { separator: true },
    { id:'docs', text:'Docs', action: () => openView('docs') },
    { id:'examples', text:'Examples', action: () => openView('examples') },
    { id:'settings', text:'Settings', action: () => openView('settings') },
  ]);
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('.context-menu')) closeContextMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeContextMenu();
    if (elFindBar.classList.contains('active')) closeFind();
    if (elAutocomplete.classList.contains('active')) hideAutocomplete();
  }
});

/* ============================================================================
   BUTTONS
   ============================================================================ */
document.getElementById('btnRun').addEventListener('click', runProgram);
document.getElementById('btnStop').addEventListener('click', () => {
  RUNCTX.stop = true;
  paused = false;
  if (pendingInput) pendingInput('');
  if (pausedResolve){ const r = pausedResolve; pausedResolve = null; r(); }
  updateDebugButtons();
});
function downloadTextFile(text, filename, mime='text/plain;charset=utf-8'){
  const blob = new Blob([text], { type:mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  // Revoking immediately can cancel the download in Firefox/Safari.
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function exportTerminal(){
  downloadTextFile(elTermOut.innerText, 'agila-output.txt');
  termWriteOk('Na-export ang output sa agila-output.txt');
}
async function copyTerminalOutput(){
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Hindi available ang clipboard dito.');
    await navigator.clipboard.writeText(elTermOut.innerText);
    termWriteOk('Nakopya ang buong output.');
  } catch (err){ termWriteErr(err?.message || 'Hindi makopya ang output.'); }
}
function uniqueImportedPath(filename){
  let safe = String(filename || 'programa.agila').split(/[\\/]/).pop().replace(/[<>:"|?*]/g, '_').trim() || 'programa.agila';
  if (!/\.[A-Za-z0-9_-]+$/.test(safe)) safe += '.agila';
  const dot = safe.lastIndexOf('.'), base = safe.slice(0,dot), ext = safe.slice(dot);
  let candidate = '/' + safe, n = 2;
  while (VFS.find(candidate)) candidate = '/' + base + ' (' + n++ + ')' + ext;
  return candidate;
}
function loadDeviceFile(){
  const input = document.createElement('input');
  input.type = 'file'; input.accept = '.agila,.txt,.js,.py';
  input.onchange = e => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const path = uniqueImportedPath(file.name);
      if (!VFS.createFile(path, String(ev.target.result ?? ''))){ termWriteErr('Hindi ma-import ang file.'); return; }
      openFile(path); saveState();
      termWriteOk('Na-import bilang ' + path + ' at binuksan sa tab.');
    };
    reader.onerror = () => termWriteErr('Hindi mabasa ang file.');
    reader.readAsText(file);
  };
  input.click();
}
elTermOut.addEventListener('click', () => { if (!pendingInput) elTermInput.focus(); });
function setTerminalCollapsed(collapsed){
  elTermPane.classList.toggle('collapsed', collapsed);
  const btn = document.getElementById('btnTermToggle');
  if (!btn) return;
  btn.textContent = collapsed ? '▸' : '▾';
  btn.title = collapsed ? 'Ipakita ang terminal' : 'Itago ang terminal';
  btn.setAttribute('aria-label', btn.title);
  btn.setAttribute('aria-expanded', String(!collapsed));
}
document.getElementById('btnTermToggle').addEventListener('click', () => {
  setTerminalCollapsed(!elTermPane.classList.contains('collapsed'));
  // An explicit click decides for the rest of the session, until the viewport flips again.
  terminalChoiceMade = true;
});

/* On a landscape phone the header plus an expanded terminal leaves the editor a few
   pixels tall, so fold the terminal away as soon as the window gets that short. */
const SHORT_VIEWPORT_PX = 520;
let terminalChoiceMade = false, autoCollapsedTerminal = false, viewportWasShort = false;
function syncTerminalToViewport(){
  const short = window.innerHeight > 0 && window.innerHeight <= SHORT_VIEWPORT_PX;
  if (short === viewportWasShort) return;
  viewportWasShort = short;
  if (short){
    terminalChoiceMade = false;
    if (!elTermPane.classList.contains('collapsed')){ setTerminalCollapsed(true); autoCollapsedTerminal = true; }
  } else if (autoCollapsedTerminal && !terminalChoiceMade){
    setTerminalCollapsed(false);
    autoCollapsedTerminal = false;
  }
}
window.addEventListener('resize', syncTerminalToViewport);

let autoRunTimer = null;
function scheduleAutoRun(){
  clearTimeout(autoRunTimer);
  autoRunTimer = setTimeout(() => { if (!RUNNING && state.autoRun) runProgram(); }, 900);
}
window.addEventListener('beforeunload', saveState);

/* ============================================================================
   INIT
   ============================================================================ */
function init(){
  const loaded = loadState() || {};
  const content = VFS.read(state.currentFile);
  elCode.value = content !== null ? content : DEFAULT_CODE;
  renderFileTabs();
  applySettings();
  updateDebugButtons();
  syncTerminalToViewport();
  termClear();
  termWriteSys('AGILA v3.1.0 — Programming sa Filipino');
  if (COARSE_POINTER){
    // Keyboard shortcuts and right-click mean nothing on a phone, so say what a finger does.
    termWriteSys('I-tap ang Takbo sa itaas para patakbuhin ang code.');
    termWriteSys('I-tap ang mga icon sa menu para sa Explorer, Docs, at iba pa.');
  } else {
    termWriteSys('I-click ang Takbo (o Ctrl+Enter) para patakbuhin.');
    termWriteSys('Right-click para sa custom menu (native menu sa labas ng editor).');
  }
  termWriteSys('I-type ang help dito para makita ang terminal commands.');
  if (!COARSE_POINTER) termWriteSys('Buksan ang Explorer, Docs, at iba pa sa left panel.');
  if (loaded.warning) termWriteErr(loaded.warning);
  const warningBar = document.getElementById('storageWarning');
  if (warningBar){
    warningBar.hidden = true;
    const dismiss = warningBar.querySelector('button');
    if (dismiss) dismiss.addEventListener('click', () => { warningBar.hidden = true; });
  }
  elCode.focus();
}
init();
