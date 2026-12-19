'use strict';
/* Shared harness for the interpreter tests.
   The interpreter is DOM-free (src/interpreter.js), so tests drive the same generator
   the browser drives and capture output through CTX.onWrite. */
const interp = require('../src/interpreter.js');

const ROOT = '/';

function resetRunState(){
  interp.RUNCTX.ticks = 0;
  interp.RUNCTX.stop = false;
  interp.RUNCTX.depth = 0;
  interp.RUNCTX.lastLine = 0;
  interp.RUNCTX.limit = 0;
  interp.RUNCTX.modules = null;
  interp.RUNCTX.moduleStack = [];
}

/** Fresh virtual file system with an optional set of files. */
function freshFS(files = {}, folders = []){
  interp.VFS.tree = { name: '', type: 'folder', children: [] };
  for (const folder of folders) interp.VFS.createFolder(folder);
  for (const [path, content] of Object.entries(files)) interp.VFS.createFile(path, content);
  resetRunState();
  return interp.VFS;
}

function mkdir(path){ return interp.VFS.createFolder(path); }
function mkfile(path, content = ''){ return interp.VFS.createFile(path, content); }

/**
 * Run AGILA source and collect its output.
 * options.input: string (or array of strings) handed to tanong()
 * options.importer: path of the file being run (for relative angkat() resolution)
 * options.stop: start with the stop flag already set (as if Stop was pressed)
 * options.limit: override the tick limit for this run
 * options.timeoutMs: guard so a runaway test cannot hang the suite
 */
function run(source, options = {}){
  resetRunState();
  // Simulate running `options.importer` as the entry file so relative imports see it.
  if (options.importer) interp.RUNCTX.moduleStack = [options.importer];
  if (options.stop) interp.RUNCTX.stop = true;
  if (options.limit) interp.RUNCTX.limit = options.limit;
  const output = [];
  interp.CTX.onWrite = text => output.push(text);
  const answers = Array.isArray(options.input) ? [...options.input]
    : options.input === undefined ? [] : [String(options.input)];

  let ast;
  try {
    ast = new interp.Parser(interp.tokenize(source)).parseProgram();
  } catch (error) {
    return { ok: false, out: output.join(''), error, phase: 'parse', steps: 0 };
  }

  const env = new interp.Env(null);
  const gen = interp.execProgram(ast, env);
  const started = Date.now();
  let steps = 0;
  try {
    let step = gen.next();
    while (!step.done){
      const event = step.value;
      if (event && event.type === 'input'){
        step = gen.next(answers.length ? answers.shift() : '');
      } else if (event && event.type === 'sleep'){
        step = gen.next();
      } else {
        step = gen.next();
      }
      if (++steps % 50000 === 0 && Date.now() - started > (options.timeoutMs || 20000)){
        throw new Error('test harness timeout');
      }
    }
  } catch (error) {
    return { ok: false, out: output.join(''), error, phase: 'run', steps, ms: Date.now() - started };
  }
  return { ok: true, out: output.join(''), error: null, steps, ms: Date.now() - started };
}

/** Run and assert success, returning the output text. */
function runOk(source, options){
  const result = run(source, options);
  if (!result.ok){
    const err = result.error;
    throw new Error(`expected program to succeed, got ${err && err.name}: ${err && err.message} (line ${err && err.line})\nsource:\n${source}`);
  }
  return result.out;
}

/** Run and assert a SulatError, returning it. */
function runErr(source, options){
  const result = run(source, options);
  if (result.ok) throw new Error(`expected an error, but the program printed: ${JSON.stringify(result.out)}`);
  return result.error;
}

const allSnippets = () => {
  const { EXAMPLES, LESSONS, CHALLENGES, KEYWORD_GUIDE } = require('../src/content.js');
  const snippets = [];
  for (const example of EXAMPLES) snippets.push({ kind: 'example', id: example.id, code: example.code });
  for (const lesson of LESSONS) snippets.push({ kind: 'lesson', id: lesson.id, code: lesson.code });
  for (const challenge of CHALLENGES) snippets.push({ kind: 'challenge', id: challenge.id, code: challenge.starter });
  for (const entry of KEYWORD_GUIDE) snippets.push({ kind: 'keyword', id: entry.words.join('/'), code: entry.example });
  return snippets;
};

module.exports = { interp, freshFS, mkdir, mkfile, run, runOk, runErr, allSnippets, resetRunState, ROOT };
