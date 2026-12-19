# AGILA — Programming sa Filipino

AGILA is a small programming language whose keywords are Filipino, plus a complete
browser IDE for learning to code: a syntax-highlighting editor, a tree-walking
interpreter, a terminal, a virtual file system, guided lessons, examples, and
auto-checked challenges.

Everything runs in the browser. No build step, no server, no network calls — open
the page and start typing.

```
sabihin("Kumusta, {}!", "Pilipinas")

bilang pangalan = "Juan"
kung (pangalan == "Juan") {
  sabihin("Ikaw si Juan!")
} kundi {
  sabihin("Hindi kita kilala.")
}
```

## Quick start

**Option 1 — just open it**

Open `index.html` in any modern browser (Chrome, Edge, Firefox, Safari). The app is
plain HTML/CSS/JS with classic `<script>` tags, so it works straight from `file://`.

**Option 2 — local server**

```bash
npm start                       # http://127.0.0.1:8080 (loopback only)
PORT=3000 npm start             # different port
HOST=0.0.0.0 npm start          # containers, dev boxes and preview environments
```

The server only serves the runtime assets (`index.html`, `styles.css`, `src/`, `docs/`):
dotfiles, `package.json`, `tests/` and the rest of the checkout return 404, traversal
attempts are rejected, and only `GET`/`HEAD` are answered.

## Using the IDE

| Area | What it does |
| --- | --- |
| Editor | Highlighting, autocomplete, auto-indent, bracket pairing, breakpoints, find & replace |
| Run controls | **Takbo** (Ctrl+Enter), **Pause**, **Step**, **Stop** |
| Terminal | Program output, `tanong()` input, and commands: `run`, `check`, `ls`, `cat`, `open`, `new`, `save`, `load`, `export`, `copy`, `backup`, `restore`, `clear`, `stop`, `history`, `pwd`, `help` |
| Left panel | Explorer, Docs, Keywords, Examples, Lessons, Challenges, Variables, Save Slots, Settings |
| Files | Virtual project stored in the browser, with tabs, folders, rename/copy/paste |

Keyboard: `Ctrl+Enter` run, `Ctrl+F` find/replace, `Tab` indent (or complete in the
terminal), `Shift+Tab` outdent, `Escape` leave the editor/close popups.

## Project layout

```
index.html            # page shell: markup + script tags
styles.css            # all styles, themes, responsive rules
src/interpreter.js    # lexer, parser, runtime, virtual file system (no DOM)
src/content.js        # examples, lessons, challenges, keyword guide (data only)
src/app.js            # editor, terminal, panels, storage (DOM layer)
tests/                # node:test suites (interpreter, content, VFS, DOM)
scripts/serve.js      # zero-dependency static server for `npm start`
docs/language.md      # language reference and gotchas
```

`src/interpreter.js` has no DOM dependencies, which is what makes it testable and
embeddable. In Node it exports its internals:

```js
const { Parser, tokenize, Env, execProgram, CTX } = require('./src/interpreter.js');
CTX.onWrite = text => process.stdout.write(text);
const ast = new Parser(tokenize('sabihin("hi")')).parseProgram();
const gen = execProgram(ast, new Env(null));
while (!gen.next().done) {}
```

## Development

```bash
npm install        # only dev dependency: jsdom (for the DOM tests)
npm test           # all suites
npm run test:unit  # interpreter, content, VFS — no browser needed
npm run test:dom   # boots index.html in jsdom and drives it
```

The test suite covers the language semantics, every code snippet shipped in the UI
(examples, lessons, challenges, keyword guide, docs blocks), the virtual file system
validation, and the browser behaviours that are easy to break: Stop interrupting a
runaway program, breakpoints landing on the right line, edits keeping undo history,
and a full `localStorage` quota producing a visible warning instead of silent data loss.

## Language

See [docs/language.md](docs/language.md) for the full reference: keywords and aliases,
syntax forms (note that `kung`, `habang`, `para`, `bawat`, and `pili` take parentheses),
operators, built-ins, modules, classes and `magulang`, error handling, and the list of
deliberate differences from JavaScript/Python.

The same documentation is built into the app under **Docs** and **Keywords**.

## Your data

- Code, files and settings are stored in this browser's `localStorage` under
  `agila-state-v3` / `agila-vfs-v3` (older `v1`/`v2` keys are migrated automatically).
- The app makes **no network requests**: no analytics, no CDN, no fonts.
- If storage is full or blocked, saving fails loudly (banner + terminal message)
  instead of silently. Use **Settings → I-download ang buong project** or the `backup`
  terminal command to keep a copy. `restore` imports it back.
- Clearing browser data deletes the project, so keep a backup of anything important.

## Browser support

Current Chrome, Edge, Firefox and Safari. The layout is usable on phones (the side
panel becomes an overlay), but the editor is best on a tablet or desktop.

## Status and limits

Learning prototype, version 3.1.0. The interpreter is not a security sandbox: run code
you trust. Programs are limited to 512 nested calls and 4,000,000 interpreter steps per
run; runaway loops can be stopped with **Stop**.

## Contributing

Bug reports and lesson suggestions are welcome. Before sending a change:
`npm test` must pass, and new behaviour should come with a test. Keep the interpreter
DOM-free and the UI resilient: user-facing errors in Filipino, technical details in the
console.

## License

[MIT](LICENSE.md) © 2026 nardjay.

Do anything you like with AGILA — study it, teach with it, change it, ship it, even sell
it — as long as the copyright notice and the permission notice stay with the copies you
distribute. It comes with no warranty. The same text is inside the app under **License**,
so learners see the terms without visiting the repo.
