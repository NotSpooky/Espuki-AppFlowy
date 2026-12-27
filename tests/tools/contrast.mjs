// Whether a person can read the texts of a page: the contrast of each color with what is behind it, as the guidelines of the web
// define it (WCAG 2.2, 1.4.3). These functions run in the page of a real browser, which knows the color of everything.

/* global document, getComputedStyle, NodeFilter */

// A page gets the functions as a text, so they name nothing from this file.
function measuring() {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  const known = new Map();
  // A color of any form as red, green, blue and opacity.
  const partsOf = (color) => {
    if (!known.has(color)) {
      pen.clearRect(0, 0, 1, 1);
      pen.fillStyle = color;
      pen.fillRect(0, 0, 1, 1);
      const [red, green, blue, opacity] = pen.getImageData(0, 0, 1, 1).data;
      known.set(color, [red, green, blue, opacity / 255]);
    }
    return known.get(color);
  };
  const over = ([red, green, blue, opacity], [behindRed, behindGreen, behindBlue]) => [
    red * opacity + behindRed * (1 - opacity), green * opacity + behindGreen * (1 - opacity), blue * opacity + behindBlue * (1 - opacity), 1];
  const linear = (channel) => { const part = channel / 255; return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4; };
  const luminance = ([red, green, blue]) => 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
  const contrast = (one, other) => {
    const [dark, light] = [luminance(one), luminance(other)].sort((first, second) => first - second);
    return (light + 0.05) / (dark + 0.05);
  };
  const behind = (node) => {
    const layers = [];
    for (let at = node; at; at = at.parentElement) {
      layers.push(partsOf(getComputedStyle(at).backgroundColor));
      if (layers.at(-1)[3] === 1) break;
    }
    return layers.reverse().reduce((under, color) => over(color, under), [255, 255, 255, 1]);
  };

  // The pairs of colors with less than 4.5: each text with each background, both as names of variables of the styles. A background that
  // lets some light through also says what is below it, as in "hover over side".
  const lowPairs = (texts, backgrounds) => {
    const probe = document.querySelector('.app').appendChild(document.createElement('i'));
    const colorOf = (names) => names.split(' over ').map((name) => { probe.style.color = `var(--${name})`; return partsOf(getComputedStyle(probe).color); })
      .reduceRight((under, color) => over(color, under), [0, 0, 0, 0]);
    const low = texts.flatMap((text) => backgrounds.map((background) => [text, background, contrast(colorOf(text), colorOf(background))]))
      .filter(([, , ratio]) => ratio < 4.5).map(([text, background, ratio]) => `${text} on ${background}: ${ratio.toFixed(2)}`);
    probe.remove();
    return low;
  };

  // The texts that a person sees now and can hardly read, with the ones of empty fields. Emojis have their own colors, and what is disabled can be pale.
  const lowTexts = () => {
    const low = new Set();
    let count = 0;
    const look = (text, node, { color, opacity }) => {
      if (!node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || node.closest('.hidden, :disabled, [aria-disabled="true"]')) return;
      const { fontSize, fontWeight } = getComputedStyle(node);
      const background = behind(node);
      const size = Number.parseFloat(fontSize);
      const isLarge = size >= 24 || (size >= 18.66 && Number(fontWeight) >= 700);
      const [red, green, blue, own] = partsOf(color);
      const ratio = contrast(over([red, green, blue, own * opacity], background), background);
      count += 1;
      if (ratio < (isLarge ? 3 : 4.5)) low.add(`"${text.slice(0, 30)}" in ${node.localName}.${node.className}: ${ratio.toFixed(2)}`);
    };
    for (const field of document.querySelectorAll('input, textarea')) {
      if (field.value !== '' || !field.placeholder) continue;
      const { color, opacity } = getComputedStyle(field, '::placeholder');
      look(field.placeholder, field, { color, opacity: Number(opacity) });
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.data.trim();
      const node = walker.currentNode.parentElement;
      if (text === '' || ['SCRIPT', 'STYLE'].includes(node.nodeName) || /^\p{Extended_Pictographic}/u.test(text)) continue;
      look(text, node, { color: getComputedStyle(node).color, opacity: 1 });
    }
    return { count, low: [...low] };
  };

  // The names of the variables of the app with one of these starts.
  const variables = (...starts) => [...new Set([...document.styleSheets].flatMap((sheet) => [...sheet.cssRules])
    .filter((rule) => rule.selectorText?.startsWith(':root')).flatMap((rule) => [...rule.style]))]
    .map((name) => name.replace(/^--/, '')).filter((name) => starts.some((start) => name.startsWith(start)));

  return { lowPairs, lowTexts, variables };
}

export const contrastInPage = `globalThis.contrast = (${String(measuring)})()`;
