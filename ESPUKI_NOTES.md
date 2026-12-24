# Notes about Espuki

Where the language, its libraries or its tools got in the way of this app, with the compiler of the commit `6a311d2`. The
most expensive ones come first in each section. Each note says what the app needed, an example, and what it does now.

## Language

- **One arm for several variants.** `TextKind` has nine variants, and most questions about a block have one answer for one
  or two of them. About thirty matches, over the kinds, the panels and the dialogs, repeat the same value for the others:
  `kind match [$code {true}, $paragraph {false}, $heading {false}, …]`. `(name of kind) equals $quote` is shorter, and then
  the compiler does not check the name. The app writes all the arms where a new kind would need a decision.
- **Conditions that stop early.** `and` and `or` compute both sides, so a check such as "it has a first item, and that one is
  a space" needs a `match` inside another one. `shortcuts.espuki` has up to eight levels because of that.
- **A failed assertion ends the whole program.** An app wants to keep its page open, or at least tell the window why it
  ended. The app saves every change before that can happen, and `ui/main.js` says that the program stopped.
- **Pairs as accumulators.** `numbers fold from [$sum 0, $count 0] {_ → step. step $accumulated → before. …}` cannot read
  `before $sum`. Each fold with two values has a struct with a name, such as `Cutting` in `rich_text.espuki`.
- **A map from a calculated list of entries.** `(Map [$key BlockId, $value Boolean]) of entries` is an error when `entries`
  comes from a `map`. The app folds with `_ with _ as _`.
- **Literals for a named range.** After `Bounded [$minimum 1, $maximum 6] → Level.`, the call `signs for 2` does not find
  `signs for Level $level`. The code writes `(Level of 2)!`.
- **Shell code over a list.** Each list of tasks or saves needs a function that calls itself with the rest of the list.

## The system

- **Replacing a file in one step, and knowing that the disk has it.** The streams have no operation for either, so
  `files.espuki` calls `rename` and `fsync` of C. It needs `fopen` and `fileno` only to get a descriptor for `fsync`.
- **A lock for one program.** The app calls `flock` of C.
- **Programs that call C only run after `espuki build`.** So `espuki run` and `espuki call` cannot try the app itself, only
  its core.
- **Writing to the standard error.** The comment of `tauri.espuki` names `print error _`, which does not exist. A program
  behind a window cannot print to its output. The app opens `/dev/stderr` as a file.

## espuki-html

- **`Json` and `JsonText` in a widget.** `docs/packages.md` says that a value can be `Json`. `widget _ showing _ sending Json
  as {…}` is an error in `value of Type in Json`: "Only the constructors make the values of Json". And
  `json from (json of "a")` gives `{"text":"\"a\""}` and not `"a"`. Both types are structs now, and the library expects them
  to have no structure. The editor sends and gets texts that have JSON inside, so each letter is written as JSON twice.
- **Types with constructors in a widget.** `value of Type in Json` cannot make a `BlockId` or a `Bounded`. The app has its
  own conversion (`json_values.espuki`), which gives each of these types to its constructor. It repeats most of the one of
  the library.
- **A page that is large and mostly the same.** The library asks for the whole page after each event. With 1,000 pages in the
  tree, that took about 30 ms for each letter. The app keeps the drawn tree in its state and decides itself when to draw it
  again (`sessions.espuki`), so a mistake there would show an old tree.
- **A widget that keeps its own content.** A widget gets its whole value each time. To send only changes, the app numbers
  them, waits for the widget to say what it has, and gives everything again to a new widget.
- **Dragging inside the page.** `$ondrop` works for elements of the page, but nothing says which one was dragged. The app
  keeps it in the state from `$ondragstart`.

## Tools

- **The words of a signature start with a small letter.** `core {Draft $draft with Enter}` says "Each parameter type needs a
  name after it, such as `NaturalNumber $position`", which does not lead to the reason.
- **Proofs about parts of a text.** `(address split by "/") at 0` stops a proof, because the tool does not know that
  splitting always gives a part. `link to _` looks at the start of the address in another way first, and then "no link runs
  code" has a proof.
- **Unused functions in imported files.** `espuki build` does not report them. `espuki search backend/browser.espuki
  is:unused` does, among the ones of the libraries.
- **The proofs of a build.** `espuki build` takes 20 seconds for this app and 4 with `--without-proofs`, so the tests use
  the second one.

What worked well: `extract` and `change` of `espuki edit` made long changes safe, and the errors that write the missing import
as a statement of a diff saved the most time of all.
