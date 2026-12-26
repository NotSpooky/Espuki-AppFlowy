// What a person cannot press because something else is over it. This function runs in the page of a real browser, which knows where
// everything is.

/* global document */

// A page gets the function as a text, so it names nothing from this file.
function looking(allowed) {
  const nameOf = (node) => (node ? `${node.localName}.${node.getAttribute('class') ?? ''} "${(node.getAttribute('aria-label') ?? node.textContent.trim()).slice(0, 30)}"` : 'nothing');
  // What is open over the page covers it, and a person closes it first.
  const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('.panel') ?? document.querySelector('.tree.open') ?? document.querySelector('.app');
  const covered = [];
  let count = 0;
  for (const node of top.querySelectorAll('button, a, input, textarea, select, summary, [role="button"], [role="checkbox"], [role="separator"][tabindex], [draggable="true"]')) {
    node.scrollIntoView({ block: 'center', inline: 'center' });
    const box = node.getBoundingClientRect();
    if (!node.checkVisibility({ visibilityProperty: true }) || node.closest('.hidden') || (allowed !== '' && node.matches(allowed))) continue;
    count += 1;
    if (box.width < 8 || box.height < 8) {
      covered.push(`${nameOf(node)} is ${box.width} pixels wide and ${box.height} high`);
      continue;
    }
    // The middle, and a place near each side.
    for (const [across, down] of [[0.5, 0.5], [0.12, 0.5], [0.88, 0.5], [0.5, 0.15], [0.5, 0.85]]) {
      const over = document.elementFromPoint(box.x + box.width * across, box.y + box.height * down);
      // A press on what is around a field, or between the letters of a name, is one on the field and on the name too.
      if (node.contains(over) || over?.contains(node)) continue;
      covered.push(`${nameOf(over)} is over ${nameOf(node)}`);
      break;
    }
  }
  return { count, covered };
}

// How many parts of the page a person can press, and the ones that something else is over. `allowed` is a selector of the ones that
// have something over them on purpose.
export const coveredInPage = (allowed = '') => `(${looking})(${JSON.stringify(allowed)})`;
