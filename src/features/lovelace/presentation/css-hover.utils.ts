/**
 * `:hover` is sticky on a phone: after a tap the finger is gone but the browser keeps the element hovered until the next tap somewhere else, so a hover colour or a lifted tile
 * stays painted. `gateHover` moves every selector that names `:hover` into `@media (hover: hover)`, the devices that really hover, and leaves the other selectors of the same
 * rule (a `:focus-visible` twin, say) where they were. Applied once to a card's whole stylesheet, so a card author writes plain `:hover` rules and gets this for free.
 * Rules inside `@media`, `@container` and `@supports` are handled the same way; an at-rule that already asks about `hover`, and `@keyframes`, `@font-face`, `@property`, stay as written.
 */

/** the index just past the `}` that closes the `{` at `open` (quoted text skipped) */
function closing(css: string, open: number): number {
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    const c = css[i];
    if (c === '"' || c === "'") {
      i = css.indexOf(c, i + 1);
      if (i < 0) return css.length;
    } else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i + 1;
  }
  return css.length;
}

/** a selector list split at its top level commas (a comma inside `:not(a, b)` or `[x="a,b"]` stays) */
function splitSelectors(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let from = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) {
      out.push(list.slice(from, i));
      from = i + 1;
    }
  }
  out.push(list.slice(from));
  return out.map((s) => s.trim()).filter(Boolean);
}

const NESTED_AT = /^@(media|container|supports)\b/;

/** `css` with every `:hover` selector gated (comments are dropped on the way) */
export const gateHover = (css: string): string => gate(css.replace(/\/\*[\s\S]*?\*\//g, ''));

function gate(css: string): string {
  let out = '';
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) return out + css.slice(i);
    const end = closing(css, open);
    const prelude = css.slice(i, open);
    const body = css.slice(open + 1, end - 1);
    const head = prelude.trim();
    if (head.startsWith('@')) {
      out +=
        NESTED_AT.test(head) && !/hover/.test(head)
          ? `${prelude}{${gate(body)}}`
          : css.slice(i, end);
    } else {
      const selectors = splitSelectors(head);
      const hovering = selectors.filter((s) => s.includes(':hover'));
      if (!hovering.length) out += css.slice(i, end);
      else {
        const rest = selectors.filter((s) => !s.includes(':hover'));
        out += ` ${rest.length ? `${rest.join(', ')} {${body}}` : ''} @media (hover: hover) { ${hovering.join(', ')} {${body}} }`;
      }
    }
    i = end;
  }
  return out;
}
