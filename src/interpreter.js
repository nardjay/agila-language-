/* ============================================================================
   AGILA v3 — Programming sa Filipino (FIXED)
   ============================================================================ */
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function fmt(v, seen = new Set()){
  if (v === null || v === undefined) return 'wala';
  if (typeof v === 'boolean') return v ? 'totoo' : 'mali';
  if (typeof v === 'number') {
    if (Number.isNaN(v)) return 'hindi-numero';
    if (!Number.isFinite(v)) return v > 0 ? 'walang-hanggan' : '-walang-hanggan';
    if (Number.isInteger(v)) return String(v);
    const rounded = Math.round(v * 1e10) / 1e10;
    // Very small values used to print as "0", which hides a real answer.
    if (rounded === 0) return v.toExponential(2).replace('e+', 'e');
    return String(rounded);
  }
  if (typeof v === 'string') return v;
  if (v.__callable) return '<gawain ' + (v.name || '') + '>';
  if (typeof v === 'object'){
    if (seen.has(v)) return '<paikot na sanggunian>';
    seen.add(v);
    let result;
    if (Array.isArray(v)) result = '[' + v.map(x => fmt(x, seen)).join(', ') + ']';
    else if (v.__class) {
      const parts = [];
      for (const k of Object.keys(v)) if (!k.startsWith('__')) parts.push(k + ': ' + fmt(v[k], seen));
      result = v.__class.name + ' {' + parts.join(', ') + '}';
    } else {
      const parts = [];
      for (const k of Object.keys(v)) if (!k.startsWith('__')) parts.push(k + ': ' + fmt(v[k], seen));
      result = '{' + parts.join(', ') + '}';
    }
    seen.delete(v);
    return result;
  }
  return String(v);
}
function typeName(v){
  if (v === null || v === undefined) return 'wala';
  if (v.__callable && v.__class) return 'klase';
  if (v.__callable) return 'gawain';
  if (v.__class) return 'bagay';
  if (typeof v === 'number') return 'numero';
  if (typeof v === 'string') return 'teksto';
  if (typeof v === 'boolean') return 'tamali';
  if (Array.isArray(v)) return 'listahan';
  if (typeof v === 'object') return 'talaan';
  return typeof v;
}
function truthy(v){
  if (v === null || v === undefined) return false;
  if (v === false) return false;
  if (v === 0) return false;
  if (v === '') return false;
  if (typeof v === 'number' && Number.isNaN(v)) return false;
  return true;
}
function num(v){
  if (typeof v === 'number'){
    if (Number.isNaN(v)) throw new SulatError('Hindi numero ang value (hindi-numero).');
    return v;
  }
  if (typeof v === 'string'){
    const text = v.trim();
    if (text === '') throw new SulatError('Walang numero sa walang laman na teksto. Suriin ang input bago gamitin ang numero().');
    const n = Number(text);
    if (Number.isNaN(n)) throw new SulatError('Hindi mabago sa numero ang "' + v + '".');
    return n;
  }
  throw new SulatError('Hindi mabago sa numero ang ' + typeName(v) + ' (' + fmt(v) + '). Gamitin ang numero(...) kung talagang numero ito.');
}
function addVals(a, b){
  if (typeof a === 'string' || typeof b === 'string') return fmt(a) + fmt(b);
  if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b];
  return num(a) + num(b);
}

/* ============================================================================
   VIRTUAL FILE SYSTEM (FIXED — renamed class to avoid conflict with const)
   ============================================================================ */
class VirtualFS {
  constructor(){
    this.tree = { name:'', type:'folder', children:[] };
    this.clipboard = null;
  }
  find(path){
    if (typeof path !== 'string') return null;
    const parts = path.split('/').filter(Boolean);
    let node = this.tree;
    for (const part of parts){
      if (node.type !== 'folder') return null;
      node = node.children.find(c => c.name === part);
      if (!node) return null;
    }
    return node;
  }
  parent(path){
    const parts = path.split('/').filter(Boolean);
    if (parts.length === 0) return null;
    parts.pop();
    return this.find('/' + parts.join('/'));
  }
  basename(path){ return path.split('/').filter(Boolean).pop() || ''; }
  createFile(path, content = ''){
    const parent = this.parent(path);
    if (!parent || parent.type !== 'folder') return false;
    const name = this.basename(path);
    if (!name || name === '.' || name === '..' || /[\\/]/.test(name)) return false;
    if (parent.children.find(c => c.name === name)) return false;
    parent.children.push({ name, type:'file', content });
    return true;
  }
  createFolder(path){
    const parent = this.parent(path);
    if (!parent || parent.type !== 'folder') return false;
    const name = this.basename(path);
    if (!name || name === '.' || name === '..' || /[\\/]/.test(name)) return false;
    if (parent.children.find(c => c.name === name)) return false;
    parent.children.push({ name, type:'folder', children:[] });
    return true;
  }
  remove(path){
    const parent = this.parent(path);
    if (!parent) return false;
    const name = this.basename(path);
    const idx = parent.children.findIndex(c => c.name === name);
    if (idx < 0) return false;
    parent.children.splice(idx, 1);
    return true;
  }
  rename(path, newName){
    if (typeof newName !== 'string' || !newName.trim() || /[\\/]/.test(newName) || newName === '.' || newName === '..') return false;
    const parent = this.parent(path);
    if (!parent || parent.type !== 'folder') return false;
    const old = this.basename(path);
    const node = parent.children.find(c => c.name === old);
    if (!node) return false;
    if (parent.children.some(c => c !== node && c.name === newName)) return false;
    node.name = newName;
    return true;
  }
  read(path){
    const node = this.find(path);
    if (!node || node.type !== 'file') return null;
    return node.content;
  }
  write(path, content){
    const node = this.find(path);
    if (!node || node.type !== 'file') return false;
    node.content = content;
    return true;
  }
  readFileNode(path){ return this.find(path); }
  serialize(){ return JSON.stringify(this.tree); }
  deserialize(json){
    try {
      const tree = JSON.parse(json);
      const valid = (node, root = false) => {
        if (!node || typeof node !== 'object' || typeof node.name !== 'string') return false;
        if (root ? node.name !== '' : (!node.name || /[\\/]/.test(node.name) || node.name === '.' || node.name === '..')) return false;
        if (node.type === 'folder') {
          if (!Array.isArray(node.children)) return false;
          const names = new Set();
          return node.children.every(c => !names.has(c?.name) && (names.add(c?.name), valid(c)));
        }
        return !root && node.type === 'file' && typeof node.content === 'string';
      };
      if (!valid(tree, true) || tree.type !== 'folder') return false;
      this.tree = tree;
      return true;
    } catch { return false; }
  }
  copyNode(node){ return JSON.parse(JSON.stringify(node)); }
}
const VFS = new VirtualFS();

/* ============================================================================
   LEXER
   ============================================================================ */
class SulatError extends Error {
  constructor(message, line, col){
    super(message); this.name='SulatError'; this.line=line||0; this.col=col||0;
  }
}
/* Coercion helpers (num, addVals, applyCompound) do not know where they were called
   from. When their error reaches an expression, copy the node's position onto it so the
   terminal can show the line and caret instead of "linya 0". */
function withPosition(err, node){
  if (err instanceof SulatError && !err.line && node && node.line){
    err.line = node.line;
    err.col = node.col || 0;
  }
  return err;
}
const KEYWORD_ALIASES = {
  lagay:'bilang', gawain:'gawin', balik:'ibalik', hinto:'tigil', tuloy:'ituloy',
  oo:'totoo', ulit:'paulit', pumili:'pili', kapag:'kaso',
  salo:'hawakan', sablay:'itapon', mula:'mana'
};
const KEYWORDS = new Set([
  'bilang','kung','kundi','habang','para','bawat','sa','gawin','ibalik',
  'tigil','ituloy','totoo','mali','wala','at','o','hindi',
  'pili','kaso','iba','subukan','hawakan','itapon','paulit','klase','mana',
  ...Object.keys(KEYWORD_ALIASES)
]);
const BUILTIN_NAMES = new Set([
  'sabihin','isulat','haba','idagdag','alisin','uri','numero','teksto',
  'saklaw','ugat','palakas','bilog','buo','taas_buong','ganap',
  'pinakamaliit','pinakamalaki','kabuuan','gitnang',
  'sapalaran','oras','petsa','putol','itaas','ibaba','hanap',
  'taglay','simula_ng','wakas_ng','letra','hati','dugtong',
  'ayos','baligtad','kopya','palitan','bilangin',
  'mapa','sala','bawasan','hanapin','lahat','may',
  'tanong','hintay','angkat'
]);
const ID_START = /[A-Za-z_\u00C0-\u024F]/;
const ID_PART  = /[A-Za-z0-9_\u00C0-\u024F]/;
const DIGIT    = /[0-9]/;

function tokenize(src){
  const tokens = [];
  const n = src.length;
  let i = 0, line = 1, col = 1;
  while (i < n){
    const c = src[i];
    if (c === '\n'){ i++; line++; col = 1; continue; }
    if (c === ' ' || c === '\t' || c === '\r'){ i++; col++; continue; }
    if (c === '/' && src[i+1] === '/'){ while (i < n && src[i] !== '\n'){ i++; col++; } continue; }
    if (c === '#'){ while (i < n && src[i] !== '\n'){ i++; col++; } continue; }
    if (c === '/' && src[i+1] === '*'){
      const sl = line, sc = col; i += 2; col += 2; let closed = false;
      while (i < n){
        if (src[i] === '*' && src[i+1] === '/'){ i += 2; col += 2; closed = true; break; }
        if (src[i] === '\n'){ line++; col = 1; i++; } else { i++; col++; }
      }
      if (!closed) throw new SulatError('Hindi natapos ang komento (/* ... */).', sl, sc);
      continue;
    }
    if (c === 'f' && (src[i+1] === '"' || src[i+1] === "'")){
      const q = src[i+1], sl = line, sc = col;
      i += 2; col += 2;
      let s = '';
      while (i < n && src[i] !== q){
        if (src[i] === '\\'){
          const nx = src[i+1];
          if (nx === 'n') s += '\n';
          else if (nx === 't') s += '\t';
          else if (nx === 'r') s += '\r';
          else if (nx === '\\') s += '\\';
          else if (nx === q) s += q;
          else s += nx;
          i += 2; col += 2;
        } else {
          if (src[i] === '\n'){ line++; col = 1; } else col++;
          s += src[i]; i++;
        }
      }
      if (i >= n) throw new SulatError('Hindi natapos ang f-string — kulang ang panipi.', sl, sc);
      i++; col++;
      tokens.push({ t:'fstr', v:s, l:sl, c:sc });
      continue;
    }
    if (c === '"' || c === "'"){
      const q = c, sl = line, sc = col; i++; col++;
      let s = '';
      while (i < n && src[i] !== q){
        if (src[i] === '\\'){
          const nx = src[i+1];
          if (nx === 'n') s += '\n';
          else if (nx === 't') s += '\t';
          else if (nx === 'r') s += '\r';
          else if (nx === '\\') s += '\\';
          else if (nx === q) s += q;
          else s += nx;
          i += 2; col += 2;
        } else {
          if (src[i] === '\n'){ line++; col = 1; } else col++;
          s += src[i]; i++;
        }
      }
      if (i >= n) throw new SulatError('Hindi natapos ang teksto — kulang ang panipi.', sl, sc);
      i++; col++;
      tokens.push({ t:'str', v:s, l:sl, c:sc });
      continue;
    }
    if (DIGIT.test(c)){
      const sl = line, sc = col; let s = '';
      while (i < n && (DIGIT.test(src[i]) || src[i] === '_')){
        if (src[i] !== '_') s += src[i]; i++; col++;
      }
      if (src[i] === '.' && DIGIT.test(src[i+1] || '')){
        s += '.'; i++; col++;
        while (i < n && DIGIT.test(src[i])){ s += src[i]; i++; col++; }
      }
      tokens.push({ t:'num', v: parseFloat(s), l:sl, c:sc });
      continue;
    }
    if (ID_START.test(c)){
      const sl = line, sc = col; let s = '';
      while (i < n && ID_PART.test(src[i])){ s += src[i]; i++; col++; }
      if (KEYWORDS.has(s)) tokens.push({ t:'kw', v:KEYWORD_ALIASES[s] || s, source:s, l:sl, c:sc });
      else tokens.push({ t:'id', v:s, l:sl, c:sc });
      continue;
    }
    const two = src.slice(i, i + 2);
    if (['==','!=','<=','>=','&&','||','+=','-=','*=','/=','..','**'].includes(two)){
      tokens.push({ t:'op', v:two, l:line, c:col }); i += 2; col += 2; continue;
    }
    if ('+-*/%=<>!'.includes(c)){
      tokens.push({ t:'op', v:c, l:line, c:col }); i++; col++; continue;
    }
    if ('(){}[],.;:'.includes(c)){
      tokens.push({ t:'punc', v:c, l:line, c:col }); i++; col++; continue;
    }
    throw new SulatError(`Hindi kilalang simbolo: "${c}".`, line, col);
  }
  tokens.push({ t:'eof', v:null, l:line, c:col });
  return tokens;
}

/* ============================================================================
   PARSER
   ============================================================================ */
class Parser {
  constructor(tokens){ this.tokens = tokens; this.pos = 0; this.depth = 0; }
  peek(k=0){ return this.tokens[this.pos + k] || this.tokens[this.tokens.length - 1]; }
  next(){ return this.tokens[this.pos++]; }
  at(t, v){ const tk = this.peek(); return tk.t === t && (v === undefined || tk.v === v); }
  eat(t, v){ return this.at(t, v) ? this.next() : null; }
  expect(t, v, msg){
    if (!this.at(t, v)){
      const tk = this.peek();
      throw new SulatError(msg || `Inaasahan ang ${v ? '"'+v+'"' : t} pero "${tk.v===null?'katapusan':tk.v}" ang nakita.`, tk.l, tk.c);
    }
    return this.next();
  }
  parseProgram(){
    const body = [];
    while (!this.at('eof')) body.push(this.parseStatement());
    return { type:'Program', body };
  }
  parseStatement(){
    const tk = this.peek();
    if (tk.t === 'kw'){
      switch (tk.v){
        case 'bilang': return this.parseVarDecl();
        case 'kung':   return this.parseIf();
        case 'habang': return this.parseWhile();
        case 'para':   return this.parseFor();
        case 'bawat':  return this.parseForEach();
        case 'klase':  return this.parseKlase();
        case 'pili':   return this.parsePili();
        case 'subukan': return this.parseSubukan();
        case 'paulit': return this.parsePaulit();
        case 'itapon': {
          this.next();
          const arg = this.parseExpression();
          this.eat('punc',';');
          return { type:'Itapon', arg, line:tk.l, col:tk.c };
        }
        case 'gawin': {
          const n1 = this.peek(1), n2 = this.peek(2);
          if (n1.t === 'id' && n2.t === 'punc' && n2.v === '(') return this.parseFuncDecl();
          break;
        }
        case 'ibalik': {
          this.next();
          let arg = null;
          if (!this.at('punc',';') && !this.at('punc','}') && !this.at('eof') && this.peek().l === tk.l){
            arg = this.parseExpression();
          }
          this.eat('punc',';');
          return { type:'Return', arg, line:tk.l, col:tk.c };
        }
        case 'tigil': this.next(); this.eat('punc',';'); return { type:'Break', line:tk.l, col:tk.c };
        case 'ituloy': this.next(); this.eat('punc',';'); return { type:'Continue', line:tk.l, col:tk.c };
      }
    }
    if (tk.t === 'punc' && tk.v === '{') return this.parseBlock();
    const expr = this.parseExpression();
    this.eat('punc',';');
    return { type:'ExprStmt', expr, line:tk.l, col:tk.c };
  }
  parseVarDecl(){
    const kw = this.next();
    const name = this.expect('id', undefined, 'Kailangan ng pangalan ng variable pagkatapos ng "bilang".');
    let init = null;
    if (this.eat('op','=')) init = this.parseExpression();
    this.eat('punc',';');
    return { type:'VarDecl', name:name.v, init, line:kw.l, col:kw.c };
  }
  parseBlock(){
    const start = this.expect('punc','{');
    const body = [];
    while (!this.at('punc','}') && !this.at('eof')) body.push(this.parseStatement());
    this.expect('punc','}', 'Kulang ang pansarang "}".');
    return { type:'Block', body, line:start.l, col:start.c };
  }
  parseIf(){
    const kw = this.next();
    this.expect('punc','(');
    const test = this.parseExpression();
    this.expect('punc',')');
    const cons = this.parseBlock();
    let alt = null;
    if (this.at('kw','kundi')){
      this.next();
      if (this.at('kw','kung')) alt = this.parseIf();
      else alt = this.parseBlock();
    }
    return { type:'If', test, cons, alt, line:kw.l, col:kw.c };
  }
  parseWhile(){
    const kw = this.next();
    this.expect('punc','(');
    const test = this.parseExpression();
    this.expect('punc',')');
    const body = this.parseBlock();
    return { type:'While', test, body, line:kw.l, col:kw.c };
  }
  parseFor(){
    const kw = this.next();
    this.expect('punc','(');
    let init = null;
    if (!this.at('punc',';')){
      if (this.at('kw','bilang')) init = this.parseVarDecl();
      else { const e = this.parseExpression(); this.expect('punc',';'); init = { type:'ExprStmt', expr:e, line:kw.l, col:kw.c }; }
    } else this.next();
    let test = null;
    if (!this.at('punc',';')) test = this.parseExpression();
    this.expect('punc',';');
    let update = null;
    if (!this.at('punc',')')) update = this.parseExpression();
    this.expect('punc',')');
    const body = this.parseBlock();
    return { type:'For', init, test, update, body, line:kw.l, col:kw.c };
  }
  parseForEach(){
    const kw = this.next();
    this.expect('punc','(');
    this.eat('kw','bilang');
    const name = this.expect('id', undefined, 'Kailangan ng pangalan ng variable sa "bawat".').v;
    this.expect('kw','sa', 'Inaasahan ang "sa" sa loob ng "bawat ( ... )".');
    const iter = this.parseExpression();
    this.expect('punc',')');
    const body = this.parseBlock();
    return { type:'ForEach', name, iter, body, line:kw.l, col:kw.c };
  }
  parseFuncDecl(){
    const kw = this.next();
    const name = this.expect('id', undefined, 'Kailangan ng pangalan ng gawain.').v;
    this.expect('punc','(');
    const params = [];
    if (!this.at('punc',')')){ do { params.push(this.expect('id').v); } while (this.eat('punc',',')); }
    this.expect('punc',')');
    const body = this.parseBlock();
    return { type:'FuncDecl', name, params, body, line:kw.l, col:kw.c };
  }
  parseKlase(){
    const kw = this.next();
    const name = this.expect('id', undefined, 'Kailangan ng pangalan ng klase.').v;
    let parent = null;
    if (this.at('kw','mana')){
      this.next();
      parent = this.expect('id', undefined, 'Kailangan ng pangalan ng parent class.').v;
    }
    this.expect('punc','{');
    const methods = [];
    while (!this.at('punc','}') && !this.at('eof')){
      if (this.at('kw','gawin')){
        this.next();
        const mname = this.expect('id', undefined, 'Kailangan ng pangalan ng method.').v;
        this.expect('punc','(');
        const params = [];
        if (!this.at('punc',')')){ do { params.push(this.expect('id').v); } while (this.eat('punc',',')); }
        this.expect('punc',')');
        const body = this.parseBlock();
        methods.push({ name: mname, params, body });
      } else {
        const tk = this.peek();
        throw new SulatError('Sa loob ng klase, kailangan ng "gawin" para sa method.', tk.l, tk.c);
      }
    }
    this.expect('punc','}');
    return { type:'Klase', name, parent, methods, line:kw.l, col:kw.c };
  }
  parsePili(){
    const kw = this.next();
    this.expect('punc','(');
    const test = this.parseExpression();
    this.expect('punc',')');
    this.expect('punc','{');
    const cases = [];
    let defaultBody = null;
    while (!this.at('punc','}') && !this.at('eof')){
      if (this.at('kw','kaso')){
        this.next();
        const value = this.parseExpression();
        this.expect('punc',':');
        const body = this.parseCaseBody();
        cases.push({ value, body });
      } else if (this.at('kw','iba')){
        this.next(); this.expect('punc',':');
        defaultBody = this.parseCaseBody();
        break;
      } else {
        const tk = this.peek();
        throw new SulatError('Inaasahan ang "kaso" o "iba" sa loob ng pili.', tk.l, tk.c);
      }
    }
    this.expect('punc','}');
    return { type:'Pili', test, cases, defaultBody, line:kw.l, col:kw.c };
  }
  parseCaseBody(){
    const body = [];
    while (!this.at('kw','kaso') && !this.at('kw','iba') && !this.at('punc','}') && !this.at('eof')){
      body.push(this.parseStatement());
    }
    return body;
  }
  parseSubukan(){
    const kw = this.next();
    const body = this.parseBlock();
    let catchParam = null, catchBody = null;
    if (this.at('kw','hawakan')){
      this.next();
      if (this.at('punc','(')){ this.next(); catchParam = this.expect('id').v; this.expect('punc',')'); }
      catchBody = this.parseBlock();
    }
    return { type:'Subukan', body, catchParam, catchBody, line:kw.l, col:kw.c };
  }
  parsePaulit(){
    const kw = this.next();
    this.expect('punc','(');
    const count = this.parseExpression();
    this.expect('punc',')');
    const body = this.parseBlock();
    return { type:'Paulit', count, body, line:kw.l, col:kw.c };
  }
  parseExpression(){
    if (++this.depth > 200){
      const tk = this.peek();
      this.depth--;
      throw new SulatError('Sobrang lalim ng expression — bawasan ang mga naka-nest na ( ) o [ ].', tk.l, tk.c);
    }
    try { return this.parseAssign(); }
    finally { this.depth--; }
  }
  parseAssign(){
    const left = this.parseOr();
    if (this.at('op','=') || this.at('op','+=') || this.at('op','-=') || this.at('op','*=') || this.at('op','/=')){
      const op = this.next();
      const right = this.parseAssign();
      return { type:'Assign', op:op.v, target:left, value:right, line:op.l, col:op.c };
    }
    return left;
  }
  parseOr(){
    let left = this.parseAnd();
    while (this.at('kw','o') || this.at('op','||')){
      const op = this.next();
      const right = this.parseAnd();
      left = { type:'Logical', op:'o', left, right, line:op.l, col:op.c };
    }
    return left;
  }
  parseAnd(){
    let left = this.parseEquality();
    while (this.at('kw','at') || this.at('op','&&')){
      const op = this.next();
      const right = this.parseEquality();
      left = { type:'Logical', op:'at', left, right, line:op.l, col:op.c };
    }
    return left;
  }
  parseEquality(){
    let left = this.parseComparison();
    while (this.at('op','==') || this.at('op','!=')){
      const op = this.next();
      const right = this.parseComparison();
      left = { type:'Binary', op:op.v, left, right, line:op.l, col:op.c };
    }
    return left;
  }
  parseComparison(){
    let left = this.parseTerm();
    while (this.at('op','<') || this.at('op','>') || this.at('op','<=') || this.at('op','>=')){
      const op = this.next();
      const right = this.parseTerm();
      left = { type:'Binary', op:op.v, left, right, line:op.l, col:op.c };
    }
    return left;
  }
  parseTerm(){
    let left = this.parseFactor();
    while (this.at('op','+') || this.at('op','-')){
      const op = this.next();
      const right = this.parseFactor();
      left = { type:'Binary', op:op.v, left, right, line:op.l, col:op.c };
    }
    return left;
  }
  parseFactor(){
    let left = this.parseUnary();
    while (this.at('op','*') || this.at('op','/') || this.at('op','%')){
      const op = this.next();
      const right = this.parseUnary();
      left = { type:'Binary', op:op.v, left, right, line:op.l, col:op.c };
    }
    return left;
  }
  parseUnary(){
    if (this.at('kw','hindi') || this.at('op','!') || this.at('op','-')){
      const op = this.next();
      const arg = this.parseUnary();
      return { type:'Unary', op: (op.v === 'hindi' ? '!' : op.v), arg, line:op.l, col:op.c };
    }
    return this.parsePower();
  }
  parsePower(){
    let left = this.parsePostfix();
    if (this.at('op','**')){
      const op = this.next();
      const right = this.parseUnary();
      left = { type:'Binary', op:'**', left, right, line:op.l, col:op.c };
    }
    return left;
  }
  parsePostfix(){
    let expr = this.parsePrimary();
    for (;;){
      if (this.at('punc','(')){
        const lp = this.next();
        const args = [];
        if (!this.at('punc',')')){ do { args.push(this.parseExpression()); } while (this.eat('punc',',')); }
        this.expect('punc',')');
        expr = { type:'Call', callee:expr, args, line:lp.l, col:lp.c };
      } else if (this.at('punc','[')){
        const lb = this.next();
        const index = this.parseExpression();
        this.expect('punc',']');
        expr = { type:'Index', object:expr, index, line:lb.l, col:lb.c };
      } else if (this.at('punc','.')){
        this.next();
        const prop = this.expect('id', undefined, 'Kailangan ng pangalan ng property pagkatapos ng ".".');
        expr = { type:'Member', object:expr, prop:prop.v, line:prop.l, col:prop.c };
      } else break;
    }
    return expr;
  }
  parsePrimary(){
    const tk = this.peek();
    if (tk.t === 'num'){ this.next(); return { type:'Literal', value:tk.v, line:tk.l, col:tk.c }; }
    if (tk.t === 'str'){ this.next(); return { type:'Literal', value:tk.v, line:tk.l, col:tk.c }; }
    if (tk.t === 'fstr'){ this.next(); return { type:'FString', content:tk.v, line:tk.l, col:tk.c }; }
    if (tk.t === 'id'){ this.next(); return { type:'Ident', name:tk.v, line:tk.l, col:tk.c }; }
    if (tk.t === 'kw'){
      if (tk.v === 'totoo'){ this.next(); return { type:'Literal', value:true, line:tk.l, col:tk.c }; }
      if (tk.v === 'mali'){ this.next(); return { type:'Literal', value:false, line:tk.l, col:tk.c }; }
      if (tk.v === 'wala'){ this.next(); return { type:'Literal', value:null, line:tk.l, col:tk.c }; }
      if (tk.v === 'gawin'){
        this.next();
        this.expect('punc','(');
        const params = [];
        if (!this.at('punc',')')){ do { params.push(this.expect('id').v); } while (this.eat('punc',',')); }
        this.expect('punc',')');
        const body = this.parseBlock();
        return { type:'FuncExpr', params, body, line:tk.l, col:tk.c };
      }
    }
    if (tk.t === 'punc' && tk.v === '('){ this.next(); const e = this.parseExpression(); this.expect('punc',')'); return e; }
    if (tk.t === 'punc' && tk.v === '['){
      this.next();
      const items = [];
      if (!this.at('punc',']')){ do { if (this.at('punc',']')) break; items.push(this.parseExpression()); } while (this.eat('punc',',')); }
      this.expect('punc',']');
      return { type:'List', items, line:tk.l, col:tk.c };
    }
    if (tk.t === 'punc' && tk.v === '{'){
      this.next();
      const entries = [];
      if (!this.at('punc','}')){
        do {
          if (this.at('punc','}')) break;
          let key;
          if (this.at('str') || this.at('id') || this.at('kw')) key = this.next().v;
          else throw new SulatError('Kailangan ng key sa object.', tk.l, tk.c);
          this.expect('punc',':');
          const value = this.parseExpression();
          entries.push([String(key), value]);
        } while (this.eat('punc',','));
      }
      this.expect('punc','}');
      return { type:'Map', entries, line:tk.l, col:tk.c };
    }
    throw new SulatError(`Hindi inaasahang "${tk.v===null?'katapusan ng code':tk.v}".`, tk.l, tk.c);
  }
}

/* ============================================================================
   RUNTIME
   ============================================================================ */
class Env {
  constructor(parent){ this.vars = new Map(); this.parent = parent || null; }
  define(name, value){ this.vars.set(name, value); }
  has(name){ let e = this; while (e){ if (e.vars.has(name)) return true; e = e.parent; } return false; }
  get(name){ let e = this; while (e){ if (e.vars.has(name)) return e.vars.get(name); e = e.parent; } return undefined; }
  set(name, value){ let e = this; while (e){ if (e.vars.has(name)){ e.vars.set(name, value); return true; } e = e.parent; } return false; }
}
const BREAK_SIGNAL = { __signal:'tigil' };
const CONTINUE_SIGNAL = { __signal:'ituloy' };
class ReturnSignal { constructor(value){ this.value = value; } }

const RUNCTX = {
  ticks: 0, stop: false, depth: 0, lastLine: 0, limit: 0,
  modules: null,            // Map<resolvedPath, exports> for angkat(); reset for every run
  moduleStack: [],          // module files currently executing (relative imports + cycle check)
};
const TICK_LIMIT = 4_000_000;
const MAX_DEPTH = 512;      // AGILA call depth; the host JS stack dies around 900
function fatalError(message, line){
  const err = new SulatError(message, line || RUNCTX.lastLine || 0, 0);
  err.fatal = true;         // subukan/hawakan must never swallow these
  return err;
}
function tick(){
  const limit = RUNCTX.limit || TICK_LIMIT;
  if (++RUNCTX.ticks > limit){
    throw fatalError('Masyadong matagal ang pagtakbo — baka may infinite loop. Tingnan kung may "habang (totoo)" na walang tigil.');
  }
  if (RUNCTX.stop) throw fatalError('Pinigil ang program.');
}

/* Output sink. The terminal in src/app.js attaches CTX.onWrite; tests can point it anywhere. */
const CTX = {
  onWrite: null,
  write(text){
    const value = String(text);
    if (typeof this.onWrite === 'function') this.onWrite(value);
  },
};

/* ---- Built-ins ---- */
const BUILTINS = new Map();
function defBuiltin(name, genFn){ BUILTINS.set(name, { __callable:true, __fn:false, name, call: genFn }); }

function formatArgs(args){
  if (args.length === 0) return '';
  const first = args[0];
  if (typeof first === 'string' && /\{\d*\}/.test(first) && args.length > 1){
    // The template is args[0]; the values start at args[1], so {0} and {} both mean
    // "first value" — previously {0} printed the template itself.
    const values = args.slice(1);
    let auto = 0;
    return first.replace(/\{(\d*)\}/g, (m, n) => {
      const idx = n === '' ? auto++ : Number(n);
      return idx < values.length ? fmt(values[idx]) : m;
    });
  }
  return args.map(value => fmt(value)).join(' ');
}
defBuiltin('sabihin', function* (args){ CTX.write(formatArgs(args) + '\n'); });
defBuiltin('isulat', function* (args){ CTX.write(formatArgs(args)); });
defBuiltin('haba', function* (args){
  const x = args[0];
  if (typeof x === 'string' || Array.isArray(x)) return x.length;
  if (x && typeof x === 'object') return Object.keys(x).filter(k => !k.startsWith('__')).length;
  throw new SulatError('Ang "haba()" ay para sa teksto, listahan, o object lang.');
});
defBuiltin('idagdag', function* (args){
  const list = args[0];
  if (!Array.isArray(list)) throw new SulatError('Ang "idagdag()" ay para sa listahan lang.');
  list.push(...args.slice(1)); return list;
});
defBuiltin('alisin', function* (args){
  const list = args[0];
  if (!Array.isArray(list)) throw new SulatError('Ang "alisin()" ay para sa listahan lang.');
  if (typeof args[1] === 'number'){
    const i = args[1] < 0 ? list.length + args[1] : args[1];
    if (i < 0 || i >= list.length) return null;
    return list.splice(i, 1)[0];
  }
  const i = list.indexOf(args[1]);
  if (i >= 0) return list.splice(i, 1)[0];
  return null;
});
defBuiltin('uri', function* (args){ return typeName(args[0]); });
defBuiltin('numero', function* (args){ return num(args[0]); });
defBuiltin('teksto', function* (args){ return fmt(args[0]); });
defBuiltin('saklaw', function* (args){
  let a, b;
  if (args.length === 1){ a = 1; b = Math.floor(num(args[0])); }
  else { a = Math.floor(num(args[0])); b = Math.floor(num(args[1])); }
  const size = Math.max(0, b - a + 1);
  if (size > 100000) throw new SulatError('Sobrang laki ng saklaw(); hanggang 100,000 items lang.');
  const out = []; for (let i = a; i <= b; i++) out.push(i); return out;
});
defBuiltin('ugat', function* (a){ return Math.sqrt(num(a[0])); });
defBuiltin('palakas', function* (a){ return Math.pow(num(a[0]), num(a[1])); });
defBuiltin('bilog', function* (a){
  const n = num(a[0]); const d = a.length > 1 ? num(a[1]) : 0;
  const f = Math.pow(10, d); return Math.round(n * f) / f;
});
defBuiltin('buo', function* (a){ return Math.floor(num(a[0])); });
defBuiltin('taas_buong', function* (a){ return Math.ceil(num(a[0])); });
defBuiltin('ganap', function* (a){ return Math.abs(num(a[0])); });
defBuiltin('pinakamaliit', function* (a){
  const values = a.length === 1 && Array.isArray(a[0]) ? a[0] : a;
  if (!values.length) return null;
  let best = Infinity; for (const value of values){ const n = num(value); if (n < best) best = n; }
  return best;
});
defBuiltin('pinakamalaki', function* (a){
  const values = a.length === 1 && Array.isArray(a[0]) ? a[0] : a;
  if (!values.length) return null;
  let best = -Infinity; for (const value of values){ const n = num(value); if (n > best) best = n; }
  return best;
});
defBuiltin('kabuuan', function* (a){
  const list = a[0];
  if (!Array.isArray(list)) throw new SulatError('Ang "kabuuan()" ay para sa listahan lang.');
  let s = 0; for (const v of list) s += num(v); return s;
});
defBuiltin('gitnang', function* (a){
  const list = a[0];
  if (!Array.isArray(list)) throw new SulatError('Ang "gitnang()" ay para sa listahan lang.');
  if (!list.length) return 0;
  let s = 0; for (const v of list) s += num(v); return s / list.length;
});
defBuiltin('sapalaran', function* (a){
  if (a.length === 0) return Math.random();
  if (a.length === 1) return Math.floor(Math.random() * num(a[0]));
  const lo = num(a[0]), hi = num(a[1]);
  return Math.floor(Math.random() * (hi - lo + 1)) + lo;
});
defBuiltin('oras', function* (){ return new Date().toLocaleTimeString('fil-PH'); });
defBuiltin('petsa', function* (){ return new Date().toLocaleDateString('fil-PH', { year:'numeric', month:'long', day:'numeric' }); });
defBuiltin('putol', function* (a){
  const s = String(a[0]);
  const st = a.length > 1 ? num(a[1]) : 0;
  const en = a.length > 2 ? num(a[2]) : s.length;
  return s.slice(st, en);
});
defBuiltin('itaas', function* (a){ return String(a[0]).toUpperCase(); });
defBuiltin('ibaba', function* (a){ return String(a[0]).toLowerCase(); });
defBuiltin('hanap', function* (a){ return String(a[0]).indexOf(String(a[1])); });
defBuiltin('taglay', function* (a){
  const x = a[0];
  if (Array.isArray(x)) return x.some(v => v === a[1] || fmt(v) === fmt(a[1]));
  return String(x).includes(String(a[1]));
});
defBuiltin('simula_ng', function* (a){ return String(a[0]).startsWith(String(a[1])); });
defBuiltin('wakas_ng', function* (a){ return String(a[0]).endsWith(String(a[1])); });
defBuiltin('letra', function* (a){ return String(a[0]).charAt(num(a[1])); });
defBuiltin('hati', function* (a){
  const s = String(a[0]); const sep = a.length > 1 ? String(a[1]) : ' ';
  return s.split(sep);
});
defBuiltin('dugtong', function* (a){
  if (!Array.isArray(a[0])) throw new SulatError('Ang "dugtong()" ay para sa listahan lang.');
  return a[0].map(value => fmt(value)).join(a.length > 1 ? String(a[1]) : '');
});
defBuiltin('ayos', function* (a){
  if (!Array.isArray(a[0])) throw new SulatError('Ang "ayos()" ay para sa listahan lang.');
  return [...a[0]].sort((x, y) => x < y ? -1 : x > y ? 1 : 0);
});
defBuiltin('baligtad', function* (a){
  if (Array.isArray(a[0])) return [...a[0]].reverse();
  return String(a[0]).split('').reverse().join('');
});
defBuiltin('kopya', function* (a){
  const v = a[0];
  if (v === null || typeof v !== 'object') return v;
  try { return structuredClone(v); } catch { return JSON.parse(JSON.stringify(v)); }
});
defBuiltin('palitan', function* (a){ return String(a[0]).split(String(a[1])).join(String(a[2])); });
defBuiltin('bilangin', function* (a){
  const x = a[0];
  if (Array.isArray(x)) return x.filter(v => v === a[1] || fmt(v) === fmt(a[1])).length;
  return String(x).split(String(a[1])).length - 1;
});
defBuiltin('mapa', function* (a){
  const list = a[0], fn = a[1];
  if (!Array.isArray(list)) throw new SulatError('Ang "mapa()" ay para sa listahan lang.');
  if (!fn || !fn.__callable) throw new SulatError('Kailangan ng gawain bilang pangalawang argumento.');
  const out = []; for (const x of list) out.push(yield* fn.call([x])); return out;
});
defBuiltin('sala', function* (a){
  const list = a[0], fn = a[1];
  if (!Array.isArray(list)) throw new SulatError('Ang "sala()" ay para sa listahan lang.');
  if (!fn || !fn.__callable) throw new SulatError('Kailangan ng gawain bilang pangalawang argumento.');
  const out = [];
  for (const x of list){ if (truthy(yield* fn.call([x]))) out.push(x); }
  return out;
});
defBuiltin('bawasan', function* (a){
  const list = a[0], fn = a[1];
  if (!Array.isArray(list)) throw new SulatError('Ang "bawasan()" ay para sa listahan lang.');
  if (!fn || !fn.__callable) throw new SulatError('Kailangan ng gawain bilang pangalawang argumento.');
  if (a.length > 2){
    let acc = a[2];
    for (const x of list) acc = yield* fn.call([acc, x]);
    return acc;
  }
  if (!list.length) return null;
  let acc = list[0];
  for (let i = 1; i < list.length; i++) acc = yield* fn.call([acc, list[i]]);
  return acc;
});
defBuiltin('hanapin', function* (a){
  const list = a[0], fn = a[1];
  if (!Array.isArray(list)) throw new SulatError('Ang "hanapin()" ay para sa listahan lang.');
  if (!fn || !fn.__callable) throw new SulatError('Kailangan ng gawain bilang pangalawang argumento.');
  for (const x of list){ if (truthy(yield* fn.call([x]))) return x; }
  return null;
});
defBuiltin('lahat', function* (a){
  const list = a[0], fn = a[1];
  if (!Array.isArray(list)) throw new SulatError('Ang "lahat()" ay para sa listahan lang.');
  if (!fn || !fn.__callable) throw new SulatError('Kailangan ng gawain bilang pangalawang argumento.');
  for (const x of list){ if (!truthy(yield* fn.call([x]))) return false; }
  return true;
});
defBuiltin('may', function* (a){
  const list = a[0], fn = a[1];
  if (!Array.isArray(list)) throw new SulatError('Ang "may()" ay para sa listahan lang.');
  if (!fn || !fn.__callable) throw new SulatError('Kailangan ng gawain bilang pangalawang argumento.');
  for (const x of list){ if (truthy(yield* fn.call([x]))) return true; }
  return false;
});
defBuiltin('tanong', function* (a){
  const prompt = a.length ? fmt(a[0]) : '';
  const answer = yield { type:'input', prompt };
  return answer === null || answer === undefined ? '' : String(answer);
});
defBuiltin('hintay', function* (a){ yield { type:'sleep', ms: Math.max(0, num(a[0]) || 0) }; });

defBuiltin('angkat', function* (a){
  const raw = String(a[0]);
  if (STDLIB[raw]) return STDLIB[raw];
  const importer = RUNCTX.moduleStack.length ? RUNCTX.moduleStack[RUNCTX.moduleStack.length - 1] : null;
  const resolved = resolvePath(raw, importer);
  const tried = importCandidates(raw, importer).join(', ');
  if (!resolved) throw new SulatError(`Hindi mahanap ang file o module: "${raw}". Tiningnan ang: ${tried}.`, RUNCTX.lastLine, 0);
  const node = VFS.readFileNode(resolved);
  if (!node || node.type !== 'file') throw new SulatError(`Hindi file ang "${raw}".`, RUNCTX.lastLine, 0);
  if (RUNCTX.moduleStack.includes(resolved)){
    throw new SulatError(`Paikot ang angkat: ${[...RUNCTX.moduleStack, resolved].join(' -> ')}.`, RUNCTX.lastLine, 0);
  }
  if (!RUNCTX.modules) RUNCTX.modules = new Map();
  if (RUNCTX.modules.has(resolved)) return RUNCTX.modules.get(resolved);
  let ast;
  try { ast = new Parser(tokenize(node.content)).parseProgram(); }
  catch (e){ throw new SulatError(`Error sa loob ng "${resolved}" — ${e.message}`, e.line, e.col); }
  const moduleEnv = new Env(null);
  RUNCTX.moduleStack.push(resolved);
  try { for (const stmt of ast.body) yield* evalStmt(stmt, moduleEnv); }
  finally { RUNCTX.moduleStack.pop(); }
  const exports = {};
  for (const [k, v] of moduleEnv.vars) exports[k] = v;
  // Isang beses lang tumatakbo ang isang module: susunod na angkat() ay cache na.
  RUNCTX.modules.set(resolved, exports);
  return exports;
});

function dirname(path){
  if (typeof path !== 'string' || !path) return '/';
  const clean = path.replace(/\/+$/, '');
  const idx = clean.lastIndexOf('/');
  return idx <= 0 ? '/' : clean.slice(0, idx);
}
function importCandidates(path, importer){
  const raw = String(path == null ? '' : path).trim();
  const out = [];
  const push = value => { if (value && !out.includes(value)) out.push(value); };
  if (!raw) return out;
  if (raw.startsWith('/')){
    push(raw); push(raw + '.agila');
  } else {
    const base = importer ? dirname(importer) : '/';
    const relative = (base === '/' ? '' : base) + '/' + raw;
    push(relative); push(relative + '.agila');
    push('/' + raw); push('/' + raw + '.agila');
  }
  return out;
}
/* Resolve a project path. Relative paths are tried from the importing file first,
   then from the project root (which keeps old root-anchored code working). */
function resolvePath(path, importer){
  for (const candidate of importCandidates(path, importer)){
    if (VFS.find(candidate)) return candidate;
  }
  return null;
}

/* ---- Functions & classes ---- */
function makeFunction(params, body, closure, name){
  return {
    __callable: true, __fn: true, name: name || 'gawain',
    *call(args){
      const fenv = new Env(closure);
      for (let i = 0; i < params.length; i++) fenv.define(params[i], i < args.length ? args[i] : null);
      try { for (const s of body) yield* evalStmt(s, fenv); }
      catch (e){ if (e instanceof ReturnSignal) return e.value; throw e; }
      return null;
    }
  };
}
function makeBoundMethod(method, inst, closureEnv, definingClass){
  return {
    __callable: true, __fn: true, name: method.name,
    *call(args){
      const fenv = new Env(closureEnv);
      fenv.define('sarili', inst);
      // `magulang` exposes the parent class so a child can call its constructor/methods.
      if (definingClass && definingClass.parent) fenv.define('magulang', makeParentView(definingClass.parent, inst));
      for (let i = 0; i < method.params.length; i++) fenv.define(method.params[i], i < args.length ? args[i] : null);
      try { for (const s of method.body.body) yield* evalStmt(s, fenv); }
      catch (e){ if (e instanceof ReturnSignal) return e.value; throw e; }
      return null;
    }
  };
}
function makeCtorMethod(method, inst, definingClass){
  return {
    __callable: true, __fn: true, name: 'bagong',
    *call(args){
      const fenv = new Env(definingClass.closureEnv);
      fenv.define('sarili', inst);
      if (definingClass.parent) fenv.define('magulang', makeParentView(definingClass.parent, inst));
      for (let i = 0; i < method.params.length; i++) fenv.define(method.params[i], i < args.length ? args[i] : null);
      try { for (const s of method.body.body) yield* evalStmt(s, fenv); }
      catch (e){ if (!(e instanceof ReturnSignal)) throw e; }
      return inst;
    }
  };
}
/* A view of the parent class that operates on the instance being built, so
   `magulang.bagong(...)` initializes this object instead of creating a new one. */
function makeParentView(parentClass, inst){
  const view = {};
  const seen = new Set();
  let c = parentClass;
  while (c){
    for (const m of c.methods){
      if (seen.has(m.name)) continue;
      seen.add(m.name);
      view[m.name] = m.name === 'bagong'
        ? makeCtorMethod(m, inst, c)
        : makeBoundMethod(m, inst, c.closureEnv, c);
    }
    c = c.parent;
  }
  return view;
}
function makeClass(node, env){
  const cls = {
    __callable: true, __class: true, name: node.name,
    methods: node.methods, parent: null, closureEnv: env,
    *call(args){
      const inst = {};
      Object.defineProperty(inst, '__class', { value: cls, enumerable: false });
      const allMethods = [];
      let c = cls;
      while (c){ for (const m of c.methods) if (m.name !== 'bagong') allMethods.push({ method:m, closure:c.closureEnv, owner:c }); c = c.parent; }
      // Define inherited methods first so a child method correctly overrides its parent.
      for (const { method, closure, owner } of allMethods.reverse()){
        Object.defineProperty(inst, method.name, { value: makeBoundMethod(method, inst, closure, owner), enumerable:false, writable:true, configurable:true });
      }
      let ctorClass = cls;
      let ctor = null;
      while (ctorClass && !ctor){
        ctor = ctorClass.methods.find(m => m.name === 'bagong') || null;
        if (!ctor) ctorClass = ctorClass.parent;
      }
      if (ctor) yield* makeCtorMethod(ctor, inst, ctorClass).call(args);
      return inst;
    }
  };
  if (node.parent){
    const pc = env.get(node.parent);
    if (!pc || !pc.__class) throw new SulatError(`Hindi kilala ang class na "${node.parent}".`, node.line, node.col);
    cls.parent = pc;
  }
  return cls;
}

/* ---- Statement evaluation ---- */
function* evalStmt(node, env){
  if (node.line) RUNCTX.lastLine = node.line;
  yield { type:'step', line: node.line || 0, env };
  switch (node.type){
    case 'Program': { for (const s of node.body){ tick(); yield* evalStmt(s, env); } break; }
    case 'Block': { const child = new Env(env); for (const s of node.body) yield* evalStmt(s, child); break; }
    case 'VarDecl': {
      const val = node.init ? yield* evalExpr(node.init, env) : null;
      env.define(node.name, val); break;
    }
    case 'ExprStmt': { yield* evalExpr(node.expr, env); break; }
    case 'If': {
      const t = yield* evalExpr(node.test, env);
      if (truthy(t)) yield* evalStmt(node.cons, env);
      else if (node.alt) yield* evalStmt(node.alt, env);
      break;
    }
    case 'While': {
      while (true){
        tick();
        const t = yield* evalExpr(node.test, env);
        if (!truthy(t)) break;
        let sig = null;
        try { yield* evalStmt(node.body, env); }
        catch (e){ if (e === BREAK_SIGNAL || e === CONTINUE_SIGNAL) sig = e; else throw e; }
        if (sig === BREAK_SIGNAL) break;
      }
      break;
    }
    case 'For': {
      const loopEnv = new Env(env);
      if (node.init) yield* evalStmt(node.init, loopEnv);
      while (true){
        tick();
        if (node.test){ const t = yield* evalExpr(node.test, loopEnv); if (!truthy(t)) break; }
        let sig = null;
        try { yield* evalStmt(node.body, loopEnv); }
        catch (e){ if (e === BREAK_SIGNAL || e === CONTINUE_SIGNAL) sig = e; else throw e; }
        if (sig === BREAK_SIGNAL) break;
        if (node.update) yield* evalExpr(node.update, loopEnv);
      }
      break;
    }
    case 'ForEach': {
      const iterable = yield* evalExpr(node.iter, env);
      let items;
      if (Array.isArray(iterable)) items = iterable;
      else if (typeof iterable === 'string') items = iterable.split('');
      else if (iterable && typeof iterable === 'object') items = Object.keys(iterable);
      else throw new SulatError('Ang "bawat" ay para sa listahan, teksto, o object lang.', node.line, node.col);
      for (const item of items){
        tick();
        const loopEnv = new Env(env);
        loopEnv.define(node.name, item);
        let sig = null;
        try { yield* evalStmt(node.body, loopEnv); }
        catch (e){ if (e === BREAK_SIGNAL || e === CONTINUE_SIGNAL) sig = e; else throw e; }
        if (sig === BREAK_SIGNAL) break;
      }
      break;
    }
    case 'FuncDecl': { env.define(node.name, makeFunction(node.params, node.body.body, env, node.name)); break; }
    case 'Klase': { env.define(node.name, makeClass(node, env)); break; }
    case 'Pili': {
      const test = yield* evalExpr(node.test, env);
      let start = -1;
      // Evaluate case expressions only until a match; later cases may have side effects.
      for (let i = 0; i < node.cases.length; i++){
        const value = yield* evalExpr(node.cases[i].value, env);
        if (looseEq(test, value)){ start = i; break; }
      }
      if (start >= 0){
        // Tanging ang tumugmang kaso lang ang tatakbo (walang tuloy-tuloy na "fallthrough").
        // Ang "ituloy" ay umaabot na sa loop sa labas, at ang "tigil" ay lumalabas sa pili.
        const cenv = new Env(env);
        try { for (const s of node.cases[start].body) yield* evalStmt(s, cenv); }
        catch (e){ if (e === BREAK_SIGNAL) return; throw e; }
      } else if (node.defaultBody){
        const denv = new Env(env);
        try { for (const s of node.defaultBody) yield* evalStmt(s, denv); }
        catch (e){ if (e === BREAK_SIGNAL) return; throw e; }
      }
      break;
    }
    case 'Subukan': {
      try { yield* evalStmt(node.body, env); }
      catch (e){
        if (e === BREAK_SIGNAL || e === CONTINUE_SIGNAL || e instanceof ReturnSignal) throw e;
        if (e instanceof SulatError && e.fatal) throw e;   // stop / tick limit are not catchable
        let errVal;
        if (e && e.__thrown) errVal = e.value;
        else if (e instanceof SulatError) errVal = e.message;
        else throw e;
        if (node.catchBody){
          const cenv = new Env(env);
          if (node.catchParam) cenv.define(node.catchParam, errVal);
          yield* evalStmt(node.catchBody, cenv);
        }
      }
      break;
    }
    case 'Itapon': { throw { __thrown: true, value: yield* evalExpr(node.arg, env) }; }
    case 'Paulit': {
      const n = Math.floor(num(yield* evalExpr(node.count, env)));
      for (let i = 0; i < n; i++){
        tick();
        const loopEnv = new Env(env); loopEnv.define('i', i);
        let sig = null;
        try { yield* evalStmt(node.body, loopEnv); }
        catch (e){ if (e === BREAK_SIGNAL || e === CONTINUE_SIGNAL) sig = e; else throw e; }
        if (sig === BREAK_SIGNAL) break;
      }
      break;
    }
    case 'Return': { const v = node.arg ? yield* evalExpr(node.arg, env) : null; throw new ReturnSignal(v); }
    case 'Break': throw BREAK_SIGNAL;
    case 'Continue': throw CONTINUE_SIGNAL;
    default: throw new SulatError('Hindi kilalang statement: ' + node.type, node.line, node.col);
  }
}

/* ---- Expression evaluation ---- */
function* evalExpr(node, env){
  switch (node.type){
    case 'Literal': return node.value;
    case 'Ident': {
      if (env.has(node.name)) return env.get(node.name);
      if (BUILTINS.has(node.name)) return BUILTINS.get(node.name);
      throw new SulatError(`Hindi kilala ang "${node.name}". Nag-declare ka na ba gamit ang "bilang"?`, node.line, node.col);
    }
    case 'FString': {
      const content = node.content;
      const parts = [];
      let i = 0;
      while (i < content.length){
        if (content[i] === '{' && content[i+1] === '{'){ parts.push('{'); i += 2; continue; }
        if (content[i] === '}' && content[i+1] === '}'){ parts.push('}'); i += 2; continue; }
        if (content[i] === '{'){
          const end = findInterpolationEnd(content, i + 1);
          if (end < 0) throw new SulatError('Hindi naisara ang expression sa f-string.', node.line, node.col);
          const exprSrc = content.slice(i + 1, end - 1);
          const parser = new Parser(tokenize(exprSrc));
          let ast;
          try { ast = parser.parseExpression(); }
          catch (e){ throw offsetFStringError(e, node); }
          if (!parser.at('eof')) throw new SulatError('May sobrang teksto sa expression ng f-string.', node.line, node.col);
          // Runtime and parse errors must surface; silently printing the braces hides real bugs.
          let val;
          try { val = yield* evalExpr(ast, env); }
          catch (e){ throw offsetFStringError(e, node); }
          parts.push(fmt(val));
          i = end;
        } else { parts.push(content[i]); i++; }
      }
      return parts.join('');
    }
    case 'List': { const out = []; for (const it of node.items) out.push(yield* evalExpr(it, env)); return out; }
    case 'Map': { const out = Object.create(null); for (const [k, v] of node.entries) out[k] = yield* evalExpr(v, env); return out; }
    case 'Unary': {
      const v = yield* evalExpr(node.arg, env);
      if (node.op === '!') return !truthy(v);
      try {
        if (node.op === '-') return -num(v);
      } catch (e){ throw withPosition(e, node); }
      throw new SulatError('Hindi kilalang unary operator: ' + node.op, node.line, node.col);
    }
    case 'Logical': {
      const l = yield* evalExpr(node.left, env);
      if (node.op === 'at') return truthy(l) ? truthy(yield* evalExpr(node.right, env)) : false;
      return truthy(l) ? true : truthy(yield* evalExpr(node.right, env));
    }
    case 'Binary': {
      const l = yield* evalExpr(node.left, env);
      const r = yield* evalExpr(node.right, env);
      try {
      switch (node.op){
        case '+': return addVals(l, r);
        case '-': return num(l) - num(r);
        case '*': return num(l) * num(r);
        case '**': return Math.pow(num(l), num(r));
        case '/': if (num(r) === 0) throw new SulatError('Hindi pwedeng mag-divide sa zero (0).', node.line, node.col); return num(l) / num(r);
        case '%': if (num(r) === 0) throw new SulatError('Hindi pwedeng mag-modulo sa zero (0).', node.line, node.col); return num(l) % num(r);
        case '==': return looseEq(l, r);
        case '!=': return !looseEq(l, r);
        case '<': return l < r;
        case '>': return l > r;
        case '<=': return l <= r;
        case '>=': return l >= r;
      }
      } catch (e){ throw withPosition(e, node); }
      throw new SulatError('Hindi kilalang operator: ' + node.op, node.line, node.col);
    }
    case 'Assign': {
      const t = node.target;
      let current, store;
      if (t.type === 'Ident'){
        if (!env.has(t.name)) throw new SulatError(`Hindi pa na-declare ang "${t.name}". Gamitin muna: bilang ${t.name} = ...`, node.line, node.col);
        current = env.get(t.name);
        store = value => env.set(t.name, value);
      } else if (t.type === 'Index'){
        const obj = yield* evalExpr(t.object, env);
        const idx = yield* evalExpr(t.index, env);
        if (obj === null || obj === undefined) throw new SulatError('Hindi mabago ang index ng "wala".', node.line, node.col);
        if (typeof idx === 'string' && ['__proto__','prototype','constructor'].includes(idx)) throw new SulatError('Hindi pinapayagan ang reserved property name.', node.line, node.col);
        if (typeof obj === 'string') throw new SulatError('Hindi mababago ang character sa teksto.', node.line, node.col);
        if (typeof obj !== 'object') throw new SulatError('Hindi mabago ang index ng ganitong uri.', node.line, node.col);
        assertMutable(obj, String(idx), node.line, node.col);
        current = obj[idx];
        store = value => { obj[idx] = value; };
      } else if (t.type === 'Member'){
        const obj = yield* evalExpr(t.object, env);
        if (!obj || typeof obj !== 'object') throw new SulatError('Hindi mabago ang property ng hindi-object.', node.line, node.col);
        if (['__proto__','prototype','constructor'].includes(t.prop)) throw new SulatError('Hindi pinapayagan ang reserved property name.', node.line, node.col);
        assertMutable(obj, t.prop, node.line, node.col);
        current = obj[t.prop];
        store = value => { obj[t.prop] = value; };
      } else throw new SulatError('Hindi mabago ang target ng assignment.', node.line, node.col);
      const val = yield* evalExpr(node.value, env);
      let nv;
      try { nv = applyCompound(node.op, current, val); }
      catch (e){ throw withPosition(e, node); }
      store(nv);
      return nv;
    }
    case 'Call': {
      const callee = yield* evalExpr(node.callee, env);
      const args = [];
      for (const a of node.args) args.push(yield* evalExpr(a, env));
      if (!callee || !callee.__callable) throw new SulatError('Hindi ito gawain — hindi pwedeng tawagan.', node.line, node.col);
      tick();
      if (RUNCTX.depth >= MAX_DEPTH){
        throw new SulatError(`Sobrang lalim ng tawag (higit ${MAX_DEPTH}) — tingnan kung may base case ang recursion.`, node.line, node.col);
      }
      RUNCTX.depth++;
      try { return yield* callee.call(args, node); }
      catch (e){ throw withPosition(e, node); }
      finally { RUNCTX.depth--; }
    }
    case 'Index': {
      const obj = yield* evalExpr(node.object, env);
      const idx = yield* evalExpr(node.index, env);
      if (obj === null || obj === undefined) throw new SulatError('Hindi makuha ang index ng "wala".', node.line, node.col);
      if (Array.isArray(obj) || typeof obj === 'string'){
        let i;
        try { i = num(idx); }
        catch (e){ throw withPosition(e, node); }
        if (!Number.isInteger(i)) throw new SulatError('Ang index ay dapat buong numero.', node.line, node.col);
        if (i < 0) i = obj.length + i;
        if (i < 0 || i >= obj.length) return null;
        return obj[i];
      }
      if (typeof obj === 'object') {
        if (typeof idx === 'string' && ['__proto__','prototype','constructor'].includes(idx)) return null;
        return Object.prototype.hasOwnProperty.call(obj, idx) ? obj[idx] : null;
      }
      throw new SulatError('Hindi makuha ang index ng ganitong uri.', node.line, node.col);
    }
    case 'Member': {
      const obj = yield* evalExpr(node.object, env);
      if (obj === null || obj === undefined) throw new SulatError('Hindi makuha ang property ng "wala".', node.line, node.col);
      if (['__proto__','prototype','constructor'].includes(node.prop)) return null;
      const v = Object.prototype.hasOwnProperty.call(obj, node.prop) ? obj[node.prop] : null;
      return v === undefined ? null : v;
    }
    case 'FuncExpr': return makeFunction(node.params, node.body.body, env, 'anonymous');
    default: throw new SulatError('Hindi kilalang expression: ' + node.type, node.line, node.col);
  }
}
/* Modules and built-ins are shared by every program in the session, so they are locked. */
function assertMutable(obj, prop, line, col){
  if (obj && (Object.isFrozen(obj) || Object.isSealed(obj))){
    throw new SulatError(`Hindi mabago ang "${prop}" — naka-lock ito (module o built-in). Gumawa ng kopya gamit ang kopya(...).`, line, col);
  }
}
function applyCompound(op, cur, val){
  switch (op){
    case '=': return val;
    case '+=': return addVals(cur, val);
    case '-=': return num(cur) - num(val);
    case '*=': return num(cur) * num(val);
    case '/=': if (num(val) === 0) throw new SulatError('Hindi pwedeng mag-divide sa zero (0).'); return num(cur) / num(val);
  }
  return val;
}
/* Return the index just past the `}` that closes an f-string interpolation.
   Braces inside quoted text belong to the expression, not to the interpolation, so
   they must not change the depth: f"{ '}' }" holds a single expression. */
function findInterpolationEnd(content, start){
  let depth = 0;
  for (let j = start; j < content.length; j++){
    const c = content[j];
    if (c === '"' || c === "'"){
      // Skip the quoted run so braces inside it are not counted as braces.
      let close = j + 1;
      while (close < content.length && content[close] !== c){
        if (content[close] === '\\') close++;   // skip the escaped character
        close++;
      }
      // An unmatched quote (for example an escaped quote that the lexer already
      // decoded) is left to the inner parser, which reports it precisely.
      if (close < content.length){ j = close; continue; }
    }
    if (c === '{') depth++;
    else if (c === '}'){
      if (depth === 0) return j + 1;
      depth--;
    }
  }
  return -1;
}

/* Ang expression sa loob ng f-string ay hiwalay na tini-tokenize, kaya nagsisimula
   muli sa 1 ang line number nito. Ibalik ito sa totoong linya ng f-string. */
function offsetFStringError(err, node){
  if (!err || err.__fstrOffset) return err;
  if (err instanceof SulatError && err.line > 0){
    const shifted = new SulatError(err.message, node.line + (err.line - 1), err.col);
    shifted.fatal = !!err.fatal;
    shifted.__fstrOffset = true;
    return shifted;
  }
  return err;
}

function looseEq(a, b){
  if (a === b) return true;
  const aNull = a === null || a === undefined, bNull = b === null || b === undefined;
  if (aNull || bNull) return aNull && bNull;
  if (typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)){
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!looseEq(a[i], b[i])) return false;
    return true;
  }
  // Ihambing ang mga key, hindi ang JSON text: {a:1,b:2} == {b:2,a:1}.
  const aKeys = Object.keys(a).filter(k => !k.startsWith('__')).sort();
  const bKeys = Object.keys(b).filter(k => !k.startsWith('__')).sort();
  if (aKeys.length !== bKeys.length) return false;
  for (let i = 0; i < aKeys.length; i++){
    if (aKeys[i] !== bKeys[i]) return false;
    if (!looseEq(a[aKeys[i]], b[bKeys[i]])) return false;
  }
  return true;
}

function* execProgram(ast, env){ for (const s of ast.body) yield* evalStmt(s, env); }

/* ============================================================================
   STDLIB MODULES
   ============================================================================ */
const STDLIB = {
  math: {
    pi: Math.PI, e: Math.E,
    ugat: BUILTINS.get('ugat'), palakas: BUILTINS.get('palakas'),
    bilog: BUILTINS.get('bilog'), buo: BUILTINS.get('buo'),
    taas_buong: BUILTINS.get('taas_buong'), ganap: BUILTINS.get('ganap'),
    pinakamaliit: BUILTINS.get('pinakamaliit'), pinakamalaki: BUILTINS.get('pinakamalaki'),
    kabuuan: BUILTINS.get('kabuuan'), gitnang: BUILTINS.get('gitnang'),
  },
  random: { sapalaran: BUILTINS.get('sapalaran') },
  time: { oras: BUILTINS.get('oras'), petsa: BUILTINS.get('petsa') },
  string: {
    haba: BUILTINS.get('haba'), itaas: BUILTINS.get('itaas'),
    ibaba: BUILTINS.get('ibaba'), putol: BUILTINS.get('putol'),
    hati: BUILTINS.get('hati'), baligtad: BUILTINS.get('baligtad'),
    palitan: BUILTINS.get('palitan'), hanap: BUILTINS.get('hanap'),
    taglay: BUILTINS.get('taglay'), simula_ng: BUILTINS.get('simula_ng'),
    wakas_ng: BUILTINS.get('wakas_ng'), letra: BUILTINS.get('letra'),
    dugtong: BUILTINS.get('dugtong'),
  },
  list: {
    haba: BUILTINS.get('haba'), idagdag: BUILTINS.get('idagdag'),
    alisin: BUILTINS.get('alisin'), mapa: BUILTINS.get('mapa'),
    sala: BUILTINS.get('sala'), bawasan: BUILTINS.get('bawasan'),
    ayos: BUILTINS.get('ayos'), baligtad: BUILTINS.get('baligtad'),
    hanapin: BUILTINS.get('hanapin'), lahat: BUILTINS.get('lahat'),
    may: BUILTINS.get('may'), kabuuan: BUILTINS.get('kabuuan'),
    gitnang: BUILTINS.get('gitnang'), bilangin: BUILTINS.get('bilangin'),
    taglay: BUILTINS.get('taglay'),
  },
};

/* Modules and built-ins are shared by every program in this session. Lock them so one
   program cannot corrupt the language for the next one (see assertMutable). */
for (const moduleName of Object.keys(STDLIB)) Object.freeze(STDLIB[moduleName]);
Object.freeze(STDLIB);
for (const record of BUILTINS.values()) Object.freeze(record);

/* Exported for the Node test suite (no effect in the browser). */
if (typeof module === 'object' && module.exports){
  module.exports = {
    SulatError, KEYWORDS, KEYWORD_ALIASES, BUILTIN_NAMES, tokenize, Parser, Env,
    ReturnSignal, BREAK_SIGNAL, CONTINUE_SIGNAL, RUNCTX, TICK_LIMIT, MAX_DEPTH, tick,
    fatalError, BUILTINS, STDLIB, fmt, typeName, truthy, num, addVals, looseEq,
    applyCompound, assertMutable, offsetFStringError, evalStmt, evalExpr, execProgram,
    makeFunction, makeClass, makeBoundMethod, makeCtorMethod, makeParentView,
    dirname, importCandidates, resolvePath, VirtualFS, VFS, CTX, esc,
  };
}
