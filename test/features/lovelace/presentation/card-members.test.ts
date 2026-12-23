import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

// Home Assistant assigns properties straight onto every card element it creates (`layout`, `isPanel`, `preview`, and `hass`, `lovelace`, `editMode`, `narrow` in some views). A class
// member of the same name is silently replaced: doshy-weather once had a layout() method and drew "this.layout is not a function". The platform's own HTMLElement members are
// off limits for the same reason. This reads the member declarations of every card class and of the base class.

const FORBIDDEN = [
  'layout',
  'isPanel',
  'preview',
  'lovelace',
  'editMode',
  'narrow',
  'panel',
  'config',
  'states',
  // HTMLElement, Element and Node members a card class must not redefine by accident
  'hidden',
  'title',
  'style',
  'part',
  'slot',
  'dir',
  'lang',
  'id',
  'inert',
  'popover',
  'translate',
  'draggable',
  'tabIndex',
  'accessKey',
  'contentEditable',
  'spellcheck',
  'autofocus',
  'nonce',
  'dataset',
  'className',
  'classList',
  'children',
  'attributes',
  'innerHTML',
  'outerHTML',
  'innerText',
  'textContent',
  'parentElement',
  'parentNode',
  'offsetWidth',
  'offsetHeight',
  'clientWidth',
  'clientHeight',
  'scrollTop',
  'scrollLeft',
  'shadowRoot',
  'click',
  'focus',
  'blur',
  'remove',
  'append',
  'prepend',
  'before',
  'after',
  'closest',
  'matches',
  'animate',
  'contains',
  'toggleAttribute',
  'checkVisibility',
  'attachInternals',
  'addEventListener',
  'dispatchEvent',
  'isConnected',
  'ownerDocument',
  'nodeName',
  'nodeType',
  'nodeValue',
  'role',
  'ariaLabel',
  'enterKeyHint',
  'inputMode',
  'onclick',
  'oninput',
  'onchange',
  'onpointerdown',
  'onkeydown',
];

const dir = join(process.cwd(), 'src/features/lovelace/presentation');
const files = readdirSync(dir).filter((f) => /^doshy-.*\.element\.ts$/.test(f));
const MEMBER =
  /^ {2}(?:(?:private|protected|public|readonly|override|static|abstract|async|declare|get|set)\s+)*([A-Za-z_$][\w$]*)\s*(?:[(:=?<!;])/gm;

test('there are card files to check', () => {
  expect(files.length).toBeGreaterThan(30);
});

test('no card class, and not the base class, declares a member Home Assistant or the platform owns', () => {
  const found: string[] = [];
  for (const f of files) {
    const source = readFileSync(join(dir, f), 'utf8');
    const text = source.slice(Math.max(0, source.search(/^(export )?(abstract )?class /m))); // the types above the class describe config keys, which may be called layout
    for (const m of text.matchAll(MEMBER))
      if (FORBIDDEN.includes(m[1]!)) found.push(`${f}: ${m[1]}`);
  }
  expect(found).toEqual([]);
});
