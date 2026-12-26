# Notes about Espuki

Where the language, its libraries or its tools got in the way of this app, with the compiler of the commit `e078df5`. The
most expensive ones come first in each section. Each note says what the app needed, an example, and what it does now.

## Language

- **A failed assertion ends the whole program.** An app wants to keep its page open, or at least tell the window why it
  ended. The app saves every change before that can happen, and `ui/main.js` says that the program stopped.
- **Asking for a variant.** `$link in value` gives an optional, so `has a value` answers whether a value has that variant, but
  not for a variant with `Nothing`, where both answers look the same. `kind equals (FieldKind [$text nothing])` answers it
  there, and the compiler checks the name. This app found that late and asked for the name of a kind in lists of texts,
  and the new kind for files was missing in one of these lists, which no check could see. A variant with an optional has the
  same problem: with `Sum [$numbered Integer?, $plain Nothing] → Kind.`, `$numbered in (Kind [$numbered nothing])` is
  `$none` and not `$some $none`, so a numbered item without a number looks like no numbered item.
- **Literals for a named range.** After `Bounded [$minimum 1, $maximum 6] → Level.`, the call `signs for 2` does not find
  `signs for Level $level`. The code writes `signs for (Level of 2)`.
- **Literals for a type that a function makes.** This does not compile, and with `(List of (Named Integer)) of [...]` neither
  ("There is no conversion from List of (Struct [...]) to List of (Named Integer)"). With the struct itself in the place of
  `Named Integer` it does, so `sheets_view.espuki` repeats the struct in each signature:

  ```espuki
  core {Named Type $item} Type {Struct [$value item, $name U8String]}.
  core {numbers} (List of (Named Integer)) {[[$value 1, $name "one"], [$value 2, $name "two"]]}.
  ```

- **A written list of structs before a list from `map`.** This does not compile, and with a function that has the type of the
  result in the place of the first list it does. The error writes the fields of one type in the order of the code and the ones
  of the other type in the order of their letters, so at first the order seems to be the difference:

  ```espuki
  core {named (List of U8String) $names} (List of (Struct [$value Integer, $name U8String])) {
    [[$value 1, $name "one"], [$value 2, $name "two"]] followed by (names map {[$value 3, $name _]})
  }.
  ```

- **The words of an assertion are fixed.** `assert _ because _` only takes a text of the code. To say which change did
  not fit, `table_editor.espuki` compares a text with the names of the changes inside the condition, so that the report
  shows it.
- **Shell code over a list.** Each list of tasks or saves needs a function that calls itself with the rest of the list.

- **An import that nothing uses hides behind another one.** After `import "sets" only [{_ has _}].`, an unused `import
  "app.espuki" only [{_ has _}].` gives no warning, because both functions have the same words. Three files of this app had such
  imports, and one of them made the check of a small file read the whole app: 10 seconds in the place of 0.3.

- **A secret in another form is not hidden.** `hide text in error messages` hides the text where a report shows it as a text. A
  report still shows the characters of the text as a list, its bytes as numbers, and a part of the text. After `hide secret in
  error messages.`, a failure of `core {check (List of Char) $letters} Nothing {assert ((length of letters) less than 3) because
  "Too long."}.` with `(List of Char) of secret` shows each letter. Here nothing that fails gets the key for Unsplash in such a
  form. A type whose values no report shows would cover every form, and also the time before the app can hide a text: the
  library decodes the message of the page first, and its own failures would show it.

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
- **Base64.** `bytes from base64 _` takes 13 ms for 120 KB and `base64 text of _` 5 ms, because they make a list for each three
  bytes, and the first one writes the text again to compare it. `backend/base64.espuki` computes each byte from its two characters
  in one `map` over a table, and takes 2 ms and 1 ms. It is a third of a page of code, which the library could have.
- **`json of _` for a long text.** A text of 480,000 letters without anything to escape takes between 7 and 25 ms, and reading it
  again 2 ms. A part of a file goes through it twice, once in the value of its widget and once in the message for the page, so a
  file goes to the page at 12 MB each second and comes from it at 50 MB.
- **`sha256 of _`.** 8 MB take 0.3 seconds, and the C library behind Python takes 0.004. The app needs it for each line of its
  files, so it is a third of the time to open a large one: `sha256 of (utf8 bytes of text)`.

- **A table in a long text (solved in `44c584a`).** A function without parameters can now take 5,000,000 steps while the program is
  compiled, so the icons of the set (`icon groups` in `icons.espuki`), which are in one text, are a constant without a change
  here. Before, the limit was 1,000,000, the program split the text again at each use, and only a note of the compiler said it.
  `backend/emoji_names.espuki` has a call for each of its 1,870 emojis since then (`emoji "😀" called "grinning face"`), and it
  stays like that: `tools/emojis.mjs` writes it, and a text would not be simpler.
- **The first item of a slice in a loop.** `markdown_lines.espuki` looked for the next place of a sign with `first of (places
  without first (boundary in places where {_ less than start}))`, for a list inside a map of a struct. A line with 100,000 of
  `**a ` took 8 seconds, and 0.3 seconds with `places at found` in its place, so the slice seems to copy the rest of the list
  each time. A small program with the same words is only a little slower, so the reason is not clear.

## The system

- **What is in a folder.** `names in folder _` gives the names, and not which ones are links or folders. To delete the files of a
  workspace, the app has to leave every link, so `deleting_data.espuki` runs the program `ls -F` instead.
- **A lock for one program, a folder, and a file that is not there yet.** The app calls `flock`, `mkdir` and `fopen` with `x` of
  C, because the library has nothing for them.
- **Programs that call C only run after `espuki build`.** So `espuki run` and `espuki call` cannot try the app itself,
  only its core.

## espuki-html

- **Types with constructors in a widget.** `value of Type in Json` cannot make a `BlockId`. The app has its own conversion
  (`json_values.espuki`), which gives each of these types to its constructor. It repeats most of the one of the library.
- **A page that is large and mostly the same.** The library asks for the whole page after each event. With 1,000 pages
  in the tree, that took about 30 ms for each letter. The app keeps the drawn tree in its state and decides itself when
  to draw it again (`sessions.espuki`), so a mistake there would show an old tree.
- **A widget that keeps its own content.** A widget gets its whole value each time. To send only changes, the app numbers
  them, waits for the widget to say what it has, and gives everything again to a new widget.
- **Files of a person.** `$onchange (with files …)` gives a whole file in one event, which has a limit of size, and no
  type of the program can show an image that is not in a file of the page. The app sends parts through its own widgets
  (`ui/media.js`) in both directions, and the page makes the address of each image itself.
- **Dragging inside the page.** `$ondrop` works for elements of the page, but nothing says which one was dragged. The app
  keeps it in the state from `$ondragstart`.

## Tools

- **The words of a signature start with a small letter.** `core {Draft $draft with Enter}` says "Each parameter type
  needs a name after it, such as `NaturalNumber $position`", which does not lead to the reason.
- **Proofs about parts of a text.** `(address split by "/") at 0` stops a proof, because the tool does not know that
  splitting always gives a part. `link to _` looks at the start of the address in another way first, and then "no link
  runs code" has a proof.
- **The same function in two modules of the library.** "files" and "programs" both have `(Result of Nothing or SystemError)
  $first and then (Result of Nothing or SystemError) $second`. A file that imports it from both gets "matches several
  functions equally well". One of them could import the other.
- **Unused functions in imported files.** `espuki build` does not report them. `espuki search backend/browser.espuki
  is:unused` does, among the ones of the libraries.
- **The proofs of a build.** `espuki build` takes 20 seconds for this app and 4 with `--without-proofs`, so the tests use
  the second one.

### Changes of many places

What joining the repeated code of this app needed from `espuki edit`, with the compiler of the commit `8e8a81f`:

- **Two values that are the same one.** A pattern cannot say that a value is in two places. `{(_ → item) with [$name
  ([(item $name), "a"] separated by "")]}` gives "has `item` both as a word and as the name of a value". With `_` in the second
  place the rewrite also takes the places where they are two values.
- **The type or the file of a value.** `with [$name …]` has the same shape for `App`, `Draft` and `TableEditor`, and a rewrite
  takes all of them. The errors stop the diff, and then only a `change` for each function is left. `(_ → Thing item)` could say
  the type, but the tool ignores it, and the same errors come back.
- **A name of the pattern that is a word of the new code.** `rewrite {(_ → title) $name} to {title of title}.` writes `thing of
  thing`. In the pattern the same mistake has a clear message.
- **The names of an import.** A rewrite of `{sign for (_ → what)}` also changes `{sign for _}` inside `import … only […]`, and
  the result does not parse.
- **A type with the name of another one.** `extract` writes the types that it finds as the messages do, `(Place from
  "kinds.espuki")`, and this is not code.
- **An item less, or a step in the middle.** `change {…} from {[item]} to {}` finds nothing, because the brackets are part of the
  old code then, so the change needs the whole list. `(groups of rows) fold …; _ with …` cannot lose only its first call.
- **A definition in another place.** Nothing moves one inside its file, or to another file with its comment and the imports of
  who uses it. Joining the code moved about 40 of them.
- **The path of a file.** `in "path"` starts at the folder of the program, and the messages write paths from the current folder.
  So for `backend/browser.espuki`, `in "backend/lists.espuki".` looks for that path inside of `backend`.
- **The path of an import.** Only `remove import` and a new `import` change it, so the new one goes to the end of the imports.

What worked well: `extract` and `change` of `espuki edit` made long changes safe, and the errors that write the missing
import as a statement of a diff saved the most time of all.
