// Waits for what a program or a page does. A computer with much to do can take long for it, so only something that is wrong gets to
// the end of the time. A test that measures how fast something is has a limit of its own.
const LONGEST = 60_000;

// Whether something was true in the time that it had.
export async function eventually(isTrue, { time = LONGEST, pause = 5 } = {}) {
  for (const end = performance.now() + time; ;) {
    if (await isTrue()) return true;
    if (performance.now() > end) return false;
    await new Promise((resolve) => { setTimeout(resolve, pause); });
  }
}
