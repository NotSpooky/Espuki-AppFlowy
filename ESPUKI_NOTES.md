# Notes about Espuki

Where the language, its libraries or its tools got in the way of this app, with the compiler of the commit `c4698bf`. The
most expensive ones come first in each section. Each note says what the app needed, an example, and what it does now.

## Language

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
  `files.espuki` calls `rename` and `fsync` of C. It needs `fopen` and `fileno` only to get a descriptor for `fsync`. The
  call holds up the whole program, so a slow disk stops the answers for that time.
- **A lock for one program.** The app calls `flock` of C.
- **Programs that call C only run after `espuki build`.** So `espuki run` and `espuki call` cannot try the app itself, only
  its core.
- **Writing to the standard error.** The comment of `tauri.espuki` names `print error _`, which does not exist. A program
  behind a window cannot print to its output. The app opens `/dev/stderr` as a file.

## espuki-html

- **Types with constructors in a widget.** `value of Type in Json` cannot make a `BlockId`. The app has its own conversion
  (`json_values.espuki`), which gives each of these types to its constructor. It repeats most of the one of the library.
- **A page that is large and mostly the same.** The library asks for the whole page after each event. With 1,000 pages in the
  tree, that took about 30 ms for each letter. The app keeps the drawn tree in its state and decides itself when to draw it
  again (`sessions.espuki`), so a mistake there would show an old tree.
- **A widget that keeps its own content.** A widget gets its whole value each time. To send only changes, the app numbers
  them, waits for the widget to say what it has, and gives everything again to a new widget.
- **Dragging inside the page.** `$ondrop` works for elements of the page, but nothing says which one was dragged. The app
  keeps it in the state from `$ondragstart`.

## Tools

- **How large a type can be.** The compiler refuses a type made of more than 32,768 types, and it counts a type with a name
  again at each place that uses it. The state of this app passed the limit when it had the editor of a document in two
  places, and undo and redo as two lists of changes. The message names the call of `serve` and not the types that are large.
  The app now has each of them once. A limit that counts a type with a name once would leave space to grow.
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
