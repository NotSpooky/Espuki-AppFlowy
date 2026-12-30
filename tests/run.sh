#!/bin/sh
# Runs every check of the app and fails when one fails: tests/run.sh [path of espuki]
#
# With the path of Chromium in the variable CHROMIUM, it also checks what only a real browser shows.
#
# It needs Node.js 24 or newer, and Rust. It does not build the window (`src-tauri`), which needs the libraries of Tauri.
espuki=${1:-${ESPUKI:-espuki}}
cd "$(dirname "$0")/.." || exit 1
for library in $(sed -n 's/^library "\([^"]*\)" .*/\1/p' libraries.espuki); do
  [ -f ".espuki/libraries/$library.files" ] || { echo "The library $library is not here. Run: $espuki library fetch ."; exit 1; }
done
results=$(mktemp -d) || exit 1
trap 'rm -rf "$results"' EXIT
# The files of the tests go away with the results.
TMPDIR=$results
export TMPDIR

# Runs a command in the background, with its output in a file with a name.
start() {
  name=$1
  shift
  ( "$@" > "$results/$name.output" 2>&1; echo $? > "$results/$name.status" ) &
}

check_scripts() {
  for file in ui/*.js tests/*.mjs tests/tools/*.mjs tools/*.mjs; do node --check "$file" || return 1; done
}

check_format() {
  status=0
  for file in backend/*.espuki tests/*.espuki tests/tools/*.espuki tests/proofs/*.espuki tools/*.espuki; do
    "$espuki" format "$file" | cmp -s - "$file" || { echo "Run espuki format on $file."; status=1; }
  done
  return $status
}

# Whether a program is there, or else what the compiler said.
is_built() {
  [ -x "$results/$1" ] || { cat "$results/$1.build"; return 1; }
}

# The page over the server, one kind of test after another, since each one already runs several at the same time.
check_page() {
  is_built browser || return 1
  status=0
  for test in writing blocks mentions reminders media pages archives workspace workspaces databases calendar inner search settings random strangers; do node "tests/$test.mjs" "$results/browser" || status=1; done
  is_built sites && is_built client || return 1
  node tests/sites.mjs "$results/sites" "$results/client" || status=1
  is_built failing || return 1
  node tests/failures.mjs "$results/failing" || status=1
  return $status
}

check_window() {
  is_built window || return 1
  node tests/window.mjs "$results/window"
}

check_browser() {
  if [ -z "$CHROMIUM" ]; then
    echo 'skipped, because the variable CHROMIUM does not have the path of a browser'
    return 0
  fi
  is_built browser || return 1
  node tests/browser.mjs "$results/browser"
}

# The compiler needs a lot of memory for the whole app, so it does one thing after another.
check_programs() {
  "$espuki" test backend/browser.espuki
  echo $? > "$results/core.status"
  status=0
  # `espuki test` runs what is in `tests`, and these programs need a folder or a server.
  for name in large browser_with_sites site_client failing_with_key; do "$espuki" check "tools/$name.espuki" || status=1; done > "$results/tools.output" 2>&1
  echo $status > "$results/tools.status"
  while read -r name file; do
    "$espuki" build --without-proofs "$file" "$results/$name" > "$results/$name.build" 2>&1 < /dev/null
  done <<PROGRAMS
browser backend/browser.espuki
sites tools/browser_with_sites.espuki
client tools/site_client.espuki
failing tools/failing_with_key.espuki
PROGRAMS
  # The program of the window needs something in the place of the window.
  ESPUKI=$espuki cargo build --quiet --locked --manifest-path tests/window/Cargo.toml --target-dir "$results/target" > "$results/window.build" 2>&1 < /dev/null &&
    mv "$results/target/debug/appflowy-without-a-window" "$results/window"
}

start scripts check_scripts
start format check_format
start docs node tests/docs.mjs
wait
check_programs > "$results/core.output" 2>&1
start page check_page
start window check_window
wait
# Alone, since it looks at what a page shows a moment after a press.
start browser check_browser
wait

failed=0
for name in core tools scripts format docs page window browser; do
  if [ "$(cat "$results/$name.status")" = 0 ]; then
    echo "passed $name"
    grep '^skipped' "$results/$name.output"
  else
    cat "$results/$name.output"
    echo "FAILED $name"
    failed=1
  fi
done
[ $failed = 0 ] && echo 'Every check passed.'
exit $failed
