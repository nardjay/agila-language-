# AGILA language reference

AGILA reads almost like Filipino sentences. This page is the complete reference for the
syntax and semantics implemented in `src/interpreter.js`. The same material is available
inside the app under **Docs** and **Keywords**.

- [Programs and comments](#programs-and-comments)
- [Values and types](#values-and-types)
- [Variables](#variables)
- [Operators](#operators)
- [Text and f-strings](#text-and-f-strings)
- [Conditions](#conditions)
- [Loops](#loops)
- [Functions](#functions)
- [Lists and objects](#lists-and-objects)
- [Classes and inheritance](#classes-and-inheritance)
- [Errors](#errors)
- [Built-ins](#built-ins)
- [Modules and projects](#modules-and-projects)
- [Limits](#limits)
- [Differences from JavaScript and Python](#differences-from-javascript-and-python)

## Programs and comments

A program is a list of statements, one per line. Semicolons are optional separators.

```
# hash comment
// slash comment
/* block
   comment */
sabihin("ok"); sabihin("ok din")
```

## Values and types

| Type | Examples | `uri()` |
| --- | --- | --- |
| number | `42`, `3.5`, `1_000_000` | `numero` |
| text | `"kumusta"`, `'kumusta'` | `teksto` |
| boolean | `totoo` / `oo` (true), `mali` (false) | `tamali` |
| nothing | `wala` (null) | `wala` |
| list | `[1, 2, 3]` | `listahan` |
| object | `{pangalan: "Juan", edad: 25}` | `talaan` |
| function | `gawin (x) { ibalik x }` | `gawain` |
| class / instance | `klase Tao { }`, `Tao()` | `klase` / `bagay` |

Falsy values are `wala`, `mali`, `0`, `""`, and NaN. **Everything else is truthy,
including empty lists and empty objects** — unlike Python.

Numbers are IEEE-754 doubles. Printing rounds to 10 decimals and switches to exponential
notation for very small values (`0.00000000001` prints as `1.00e-11`).

## Variables

```
bilang pangalan = "Juan"      # "lagay" is an alias for "bilang"
pangalan = "Maria"            # assignment needs an existing variable
bilang bilang_pa            # declared, value is wala
```

Assigning to an undeclared name is an error, because a typo should not silently create a
new variable. `+=`, `-=`, `*=`, `/=` work on variables, indexes and properties.

## Operators

From lowest to highest precedence:

| Level | Operators |
| --- | --- |
| assignment | `=` `+=` `-=` `*=` `/=` |
| or | `o`, `\|\|` |
| and | `at`, `&&` |
| equality | `==`, `!=` |
| comparison | `<`, `>`, `<=`, `>=` |
| additive | `+`, `-` |
| multiplicative | `*`, `/`, `%` |
| power | `**` (right-associative) |
| unary | `hindi`, `!`, `-` |
| postfix | call `( )`, index `[ ]`, member `.` |

Notes:

- `+` concatenates when either side is text, and appends lists: `[1] + [2]` is `[1, 2]`.
- Arithmetic only accepts numbers and numeric text. `wala + 1`, `[5] * 2` and `{a: 1} + 1`
  are errors instead of silently becoming `1`, `10` or a crash.
- `-2 ** 2` is `-4` (power binds tighter than unary minus) and `2 ** 3 ** 2` is `512`.
- Division or modulo by zero is an error with a line number.
- `==` compares structure: `{a: 1, b: 2} == {b: 2, a: 1}` is `totoo`, `[1, 2] == [1, 2]`
  is `totoo`, and values of different types are never equal (`1 == "1"` is `mali`).
- Indexing past the end returns `wala`; negative indexes count from the end.

## Text and f-strings

```
bilang pangalan = "Juan"
sabihin("Kumusta, " + pangalan)
sabihin("Kumusta, {}!", pangalan)        # sabihin() fills {} and {0}, {1}, ...
sabihin(f"Kumusta, {pangalan}!")         # f-string: any expression inside { }
sabihin(f"{{literal braces}}")           # {{ and }} escape braces
sabihin(f"{ '}' + '{' }")                # braces inside quotes belong to the expression
```

Escapes inside text: `\n`, `\t`, `\r`, `\\`, and `\"` / `\'`. A string may span lines.

Text helpers: `haba`, `itaas`, `ibaba`, `putol`, `hanap`, `taglay`, `simula_ng`,
`wakas_ng`, `hati(text, separator)`, `palitan(text, mula, papunta)`, `letra(text, i)`,
`bilangin(text, sub)`, `baligtad(text)`. To join a list into one string use
`dugtong(listahan, pagitan)`.

## Conditions

Parentheses around the condition are **required**.

```
kung (puntos >= 75) {
  sabihin("Pasado")
} kundi kung (puntos >= 60) {
  sabihin("Kulang pa ng kaunti")
} kundi {
  sabihin("Bagsak")
}
```

`pili` is the switch. Each case takes a colon, and its body runs until the next `kaso`,
`iba`, or the closing brace:

```
pili (araw) {
  kaso 1: sabihin("Lunes")
  kaso 2: sabihin("Martes")
  iba: sabihin("Ibang araw")
}
```

**Only the first matching case runs** — there is no C-style fallthrough. Inside a `pili`,
`tigil` leaves the `pili` and `ituloy` continues the enclosing loop.

## Loops

```
habang (buhay > 0) { buhay = buhay - 1 }

para (bilang i = 1; i <= 3; i = i + 1) { sabihin(i) }
para (; maySusunod();) { }               # any section may be empty

bawat (bilang prutas sa ["mangga", "saging"]) { sabihin(prutas) }
bawat (bilang letra sa "abc") { sabihin(letra) }   # text and objects also work

paulit (3) { sabihin(i) }                # repeats 3 times, i is 0, 1, 2
```

`tigil` breaks the loop, `ituloy` skips to the next iteration. Loops have a step budget
(see [Limits](#limits)) so an accidental `habang (totoo) { }` cannot lock the tab; the
**Stop** button interrupts it too.

## Functions

```
gawin doble(n) {
  ibalik n * 2
}

gawin kumusta(pangalan) {
  kung (pangalan == wala) { ibalik "Kumusta!" }
  ibalik "Kumusta, " + pangalan + "!"
}

bilang f = gawin (x) { ibalik x + 1 }    # anonymous function
sabihin(f(1))
```

- Missing arguments are `wala`; there are no default values or varargs.
- A function without `ibalik` returns `wala`.
- Functions capture their defining scope, so counters work:

```
gawin counter() {
  bilang n = 0
  ibalik gawin () { n += 1
    ibalik n }
}
bilang susunod = counter()
susunod()
sabihin(susunod())        # 2
```

## Lists and objects

```
bilang bibilhin = ["bigas", "itlog"]
idagdag(bibilhin, "mangga")
sabihin(bibilhin[0])           # bigas
sabihin(bibilhin[-1])          # mangga
sabihin(haba(bibilhin))        # 3

bilang tao = {pangalan: "Juan", edad: 25}
sabihin(tao.pangalan)
tao.edad += 1
bilang key = "edad"
sabihin(tao[key])              # 26
```

Object keys may be bare identifiers or quoted text. `__proto__`, `prototype` and
`constructor` are blocked in reads and writes.

Higher-order helpers: `mapa`, `sala`, `bawasan`, `hanapin`, `lahat`, `may`, `ayos`,
`baligtad`, `kopya`, `kabuuan`, `gitnang`.

## Classes and inheritance

```
klase Tao {
  gawin bagong(pangalan) {          # constructor
    sarili.pangalan = pangalan
  }
  gawin kumusta() {
    ibalik "Kumusta, " + sarili.pangalan
  }
}

klase Guro mana Tao {                # "mana" inherits; "mula" is an alias
  gawin bagong(pangalan, asignatura) {
    magulang.bagong(pangalan)        # call the parent constructor explicitly
    sarili.asignatura = asignatura
  }
  gawin kumusta() {
    ibalik magulang.kumusta() + " (" + sarili.asignatura + ")"
  }
}

bilang g = Guro("Maria", "Math")
sabihin(g.kumusta())                 # Kumusta, Maria (Math)
```

- `sarili` is `this`; `bagong` is the constructor; `magulang` gives access to the parent
  class's constructor and methods *on the current instance*.
- The parent constructor is **not** called automatically. If a child defines `bagong`,
  it must call `magulang.bagong(...)` when the parent has state to initialize.
- Methods are non-enumerable, so they do not appear when printing an instance.

## Errors

```
subukan {
  itapon "May problema!"             # "sablay" is an alias
} hawakan (err) {                    # "salo" is an alias; the (err) part is optional
  sabihin("Nahuli: " + err)
}
```

- `hawakan` catches language errors (`SulatError`) and values raised with `itapon`.
- Runtime errors carry a line and column, so the terminal shows the offending source line.
- **Not catchable:** pressing **Stop** and hitting the step limit. Those are fatal by
  design, so a `subukan` block cannot trap the user in a runaway program.
- Host failures such as stack exhaustion are converted into a normal-looking Filipino
  error instead of leaking `Maximum call stack size exceeded`.

## Built-ins

| Group | Functions |
| --- | --- |
| Output and input | `sabihin`, `isulat`, `tanong` |
| Conversion | `numero`, `teksto`, `uri`, `kopya` |
| Text | `haba`, `itaas`, `ibaba`, `putol`, `hanap`, `taglay`, `simula_ng`, `wakas_ng`, `hati`, `palitan`, `letra`, `bilangin`, `baligtad` |
| Numbers | `ugat`, `palakas`, `bilog`, `buo`, `taas_buong`, `ganap`, `pinakamaliit`, `pinakamalaki` |
| Lists | `idagdag`, `alisin`, `mapa`, `sala`, `bawasan`, `ayos`, `hanapin`, `lahat`, `may`, `dugtong`, `kabuuan`, `gitnang`, `saklaw` |
| Environment | `sapalaran`, `oras`, `petsa`, `hintay`, `angkat` |

Details worth knowing:

- `saklaw(a, b)` includes both ends; `saklaw(n)` is `1..n`. If `a > b` the result is
  empty (it never counts backwards).
- `saklaw` refuses lists larger than 100,000 items.
- `hintay(ms)` pauses the program (the only place the UI is guaranteed to stay responsive
  even without a loop).
- `sapalaran(a, b)` is inclusive of both ends.
- `idagdag(listahan, ...halaga)` appends in place and returns the list.
- `alisin(listahan, index)` removes by position (negative counts from the end);
  `alisin(listahan, halaga)` removes the first match. Both return the removed item, or
  `wala` when nothing matched.
- `dugtong(listahan, pagitan)` joins every item into text using `pagitan` (default `""`).

## Modules and projects

```
bilang math = angkat("math")
sabihin(math.pi)
sabihin(math.ugat(144))

bilang helper = angkat("/lib/helper.agila")
bilang lokal = angkat("kapatid.agila")     # relative to the importing file
```

- Built-in modules: `math`, `random`, `time`, `string`, `list`.
- Project modules are plain `.agila` files; every top-level variable they define is
  exported under its own name.
- Resolution order for a relative path: the importing file's folder, then the project
  root. The `.agila` extension is optional.
- A module runs **once per program**; later `angkat` calls reuse the same exports.
- Circular imports (`a` → `b` → `a`) are reported as an error with the chain.
- Built-in modules and functions are frozen: assignment (`math.pi = 3`) raises an error
  and cannot corrupt the language for later runs.

## Limits

| Limit | Value | Why |
| --- | --- | --- |
| Nested calls | 512 | Produces a catchable language error before the host stack dies |
| Expression nesting | 200 | Keeps the parser from overflowing on `((((…))))` |
| Interpreter steps per run | 4,000,000 | Bounds runaway loops; **Stop** interrupts sooner |
| `saklaw` size | 100,000 | Avoids accidental memory blowups |
| Terminal scrollback | 2,500 lines | Keeps long outputs responsive |

## Differences from JavaScript and Python

- Keywords are Filipino, and aliases exist (`lagay`, `gawain`, `balik`, `hinto`, `tuloy`,
  `oo`, `ulit`, `pumili`, `kapag`, `salo`, `sablay`, `mula`).
- Conditions and loop headers require parentheses: `kung (x) { }`, not `kung x { }`.
- `pili` does not fall through, and `ituloy` belongs to loops, not to `pili`.
- Assignment never creates a variable; `bilang` is required the first time.
- Arithmetic is strict: no implicit conversion of `wala`, booleans, lists or objects.
- Empty lists and empty objects are truthy.
- `==` compares objects by content, ignoring key order.
- There is no `eval`, no `import` of JavaScript, and no access to the DOM from AGILA code.
