#!/bin/sh
# Runs every check of the app and fails when one fails: tests/run.sh [path of espuki]
#
# It needs Node.js 24 or newer. It does not build the window (`src-tauri`), which needs the libraries of Tauri.
espuki=${1:-${ESPUKI:-espuki}}
cd "$(dirname "$0")/.." || exit 1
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

# Every test and proof has to be in the output, because `espuki test` also ends well when it finds none of them, as it does
# outside of a git repository.
check_core() {
  "$espuki" test backend/browser.espuki > "$results/tests" 2>&1
  status=$?
  cat "$results/tests"
  for file in tests/*.espuki tests/proofs/*.espuki; do
    grep -q "^  [a-z]* $file" "$results/tests" || { echo "$file did not run."; status=1; }
  done
  return $status
}

check_scripts() {
  for file in ui/*.js tests/*.mjs tests/tools/*.mjs tools/*.mjs; do node --check "$file" || return 1; done
}

check_format() {
  status=0
  for file in backend/*.espuki tests/*.espuki tests/tools/*.espuki tests/proofs/*.espuki tools/*.espuki; do
    # This one is a copy of the library.
    [ "$file" = backend/tauri.espuki ] && continue
    "$espuki" format "$file" | cmp -s - "$file" || { echo "Run espuki format on $file."; status=1; }
  done
  return $status
}

# The page over the server, one kind of test after another, since each one already runs several at the same time.
check_page() {
  "$espuki" build --without-proofs backend/browser.espuki "$results/browser" || return 1
  status=0
  for test in writing blocks mentions media pages workspace databases calendar inner random; do node "tests/$test.mjs" "$results/browser" || status=1; done
  return $status
}

check_window() {
  "$espuki" build --without-proofs backend/window.espuki "$results/window" && node tests/window.mjs "$results/window"
}

start core check_core
start tools "$espuki" check tools/large.espuki
start scripts check_scripts
start format check_format
start docs node tests/docs.mjs
start page check_page
start window check_window
wait

failed=0
for name in core tools scripts format docs page window; do
  if [ "$(cat "$results/$name.status")" = 0 ]; then
    echo "passed $name"
  else
    cat "$results/$name.output"
    echo "FAILED $name"
    failed=1
  fi
done
[ $failed = 0 ] && echo 'Every check passed.'
exit $failed
