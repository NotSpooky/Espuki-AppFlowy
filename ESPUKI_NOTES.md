# Notes about Espuki

Where the language, its libraries or its tools got in the way of this app, with the compiler of the commit `c968aa6`. The
most expensive ones come first in each section. Each note says what the app needed, an example, and what it does now.

## Language

- **Conditions that stop early.** `and` and `or` compute both sides, so a check such as "it has a first item, and that
  one is a space" needs a `match` inside another one. `shortcuts.espuki` has up to eight levels because of that.
- **A failed assertion ends the whole program.** An app wants to keep its page open, or at least tell the window why it
  ended. The app saves every change before that can happen, and `ui/main.js` says that the program stopped.
- **The same key twice in a map from a list.** `(Map [$key U8String, $value Boolean]) of (names map {[$key _, $value
  true]})` stops the program when a name is there twice. A set of names, or the first place of each name, still needs a
  fold with `_ with _ as _`, as in `lists.espuki` and `arranging.espuki`. A form that keeps the last value would be
  enough.
- **Asking for a variant.** `$link in value` gives an optional, so `has a value` answers whether a value has that variant, but
  not for a variant with `Nothing`, where both answers look the same. `kind equals (FieldKind [$text nothing])` answers it
  there, and the compiler checks the name. This app found that late and asked for the name of a kind in lists of texts,
  and the new kind for files was missing in one of these lists, which no check could see.
- **Literals for a named range.** After `Bounded [$minimum 1, $maximum 6] → Level.`, the call `signs for 2` does not find
  `signs for Level $level`. The code writes `signs for (Level of 2)`.
- **The words of an assertion are fixed.** `assert _ because _` only takes a text of the code. To say which change did
  not fit, `table_editor.espuki` compares a text with the names of the changes inside the condition, so that the report
  shows it.
- **Shell code over a list.** Each list of tasks or saves needs a function that calls itself with the rest of the list.

## Slow cases

- **Reading many small values of a JSON text.** The app opens a database of 10,000 rows and 20 fields in about 1.2
  seconds, for a file of 8 MB. Reading the JSON takes more than half of that, and most of it is for the next token. This
  program takes 6.4 seconds with 8,000,000 (a text of 24 MB) and 0.8 seconds with 1,000,000:

  ```espuki
  import "json".
  core {read NaturalNumber $count numbers} NaturalNumber {
    ["[", ((NaturalNumber of 0) until count) map {"12"}; separated by ",", "]"] separated by "" → text.
    (json value of text) match [$failed {0}, $succeeded {length of ((items of _)! map {integer of _})}]
  }.
  ```

  Each value is read twice: `json value of _` goes through all the tokens, and `integer of _` or `field _ of _` goes
  through them again. In the profile, `_ at _ is one of _` alone takes 13% of the time.
- **`sha256 of _`.** 8 MB take 0.3 seconds, and the C library behind Python takes 0.004. The app needs it for each line of its
  files, so it is a third of the time to open a large one: `sha256 of (utf8 bytes of text)`.

- **The first item of a slice in a loop.** `markdown_lines.espuki` looked for the next place of a sign with `first of (places
  without first (boundary in places where {_ less than start}))`, for a list inside a map of a struct. A line with 100,000 of
  `**a ` took 8 seconds, and 0.3 seconds with `places at found` in its place, so the slice seems to copy the rest of the list
  each time. A small program with the same words is only a little slower, so the reason is not clear.

- **Checking the whole app without `espuki serve`.** `espuki check backend/browser.espuki` takes 13 to 35 seconds, and with
  the process of `serve` 1 to 8 after a change. The app has about 29,000 lines of Espuki.

## The system

- **Replacing a file in one step, and knowing that the disk has it.** The streams have no operation for either, so
  `files.espuki` calls `rename` and `fsync` of C. It needs `fopen` and `fileno` only to get a descriptor for `fsync`. The
  call holds up the whole program, so a slow disk stops the answers for that time.
- **A lock for one program.** The app calls `flock` of C.
- **Programs that call C only run after `espuki build`.** So `espuki run` and `espuki call` cannot try the app itself,
  only its core.
- **Writing to the standard error.** A program behind a window cannot print to its output, which has the messages for the
  window, and the library has nothing that writes to the standard error. The app opens `/dev/stderr` as a file.

## espuki-html

- **Types with constructors in a widget.** `value of Type in Json` cannot make a `BlockId`. The app has its own conversion
  (`json_values.espuki`), which gives each of these types to its constructor. It repeats most of the one of the library.
- **A page that is large and mostly the same.** The library asks for the whole page after each event. With 1,000 pages
  in the tree, that took about 30 ms for each letter. The app keeps the drawn tree in its state and decides itself when
  to draw it again (`sessions.espuki`), so a mistake there would show an old tree.
- **A widget that keeps its own content.** A widget gets its whole value each time. To send only changes, the app numbers
  them, waits for the widget to say what it has, and gives everything again to a new widget.
- **The choices of a `select`.** `$onchange (with text …)` gives the text of the chosen option, and each option often
  stands for an event. The app numbers the options and looks for the number again (`choice of _ among _` in
  `panels_view.espuki`). An event for each `$option` would be shorter.
- **Files of a person.** `$onchange (with files …)` gives a whole file in one event, which has a limit of size, and no
  type of the program can show an image that is not in a file of the page. The app sends parts through its own widgets
  (`ui/media.js`) in both directions, and the page makes the address of each image itself.
- **What a grid needs from the browser.** The first row in sight, the size of an element, and dragging with a pointer
  have no event in the library. `ui/grid.js` is a widget without content that listens to the element around it, which no
  document of the library describes as allowed.
- **The icon of the window.** The browser asks for `/favicon.ico`, which the library does not have, and notes an error.
- **Dragging in Firefox.** It only starts a drag when the page gives it some data, and the library gives none, so a person who
  uses Firefox cannot drag the pages, the rows and the cards. The menus move them too. `ui/client.js` could call
  `dataTransfer.setData` for each `$ondragstart`.
- **Dragging inside the page.** `$ondrop` works for elements of the page, but nothing says which one was dragged. The app
  keeps it in the state from `$ondragstart`.

## Tools

- **The words of a signature start with a small letter.** `core {Draft $draft with Enter}` says "Each parameter type
  needs a name after it, such as `NaturalNumber $position`", which does not lead to the reason.
- **Proofs about parts of a text.** `(address split by "/") at 0` stops a proof, because the tool does not know that
  splitting always gives a part. `link to _` looks at the start of the address in another way first, and then "no link
  runs code" has a proof.
- **The end of the compiler process.** `espuki build` goes to the process of `espuki serve`, whose memory then grows by about
  what a build takes. With a limit of 4 GB for one program, it ended with `memory allocation of 20054016 bytes failed`. The
  build only said "gave an answer that cannot be read: The message is not a response", and not that the process was gone. A
  build in a program of its own, as without `serve`, would keep the process small.
- **Unused functions in imported files.** `espuki build` does not report them. `espuki search backend/browser.espuki
  is:unused` does, among the ones of the libraries.
- **The proofs of a build.** `espuki build` takes 20 seconds for this app and 4 with `--without-proofs`, so the tests use
  the second one.

What worked well: `extract` and `change` of `espuki edit` made long changes safe, and the errors that write the missing
import as a statement of a diff saved the most time of all.
