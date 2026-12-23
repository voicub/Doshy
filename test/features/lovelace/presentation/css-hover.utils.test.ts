import { expect, test } from 'vitest';
import { BASE_CSS } from '@/features/lovelace/presentation/base-styles.constants';
import { gateHover } from '@/features/lovelace/presentation/css-hover.utils';

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

test('a hover rule moves into the hover media query, other rules stay', () => {
  const out = squash(gateHover('.a { color: red; } .b:hover { color: blue; }'));
  expect(out).toBe('.a { color: red; } @media (hover: hover) { .b:hover { color: blue; } }');
});

test('only the hover selectors of a list are gated, a focus twin keeps working on touch', () => {
  const out = squash(gateHover('.sl:hover .h, .sl:focus-visible .h, .sl.drag .h { x: 1; }'));
  expect(out).toBe(
    '.sl:focus-visible .h, .sl.drag .h { x: 1; } @media (hover: hover) { .sl:hover .h { x: 1; } }',
  );
});

test('a comma inside a pseudo class does not split the selector', () => {
  const out = squash(gateHover('.a:not(.b, .c):hover { x: 1; }'));
  expect(out).toBe('@media (hover: hover) { .a:not(.b, .c):hover { x: 1; } }');
});

test('rules inside @media and @container are gated, hover queries and keyframes are left alone', () => {
  expect(squash(gateHover('@container hcp (max-width: 330px) { .a:hover { x: 1; } }'))).toBe(
    '@container hcp (max-width: 330px) { @media (hover: hover) { .a:hover { x: 1; } } }',
  );
  const asked = '@media (hover: none) { .hm-c:hover { opacity: 1; } }';
  expect(gateHover(asked)).toBe(asked);
  const frames = '@keyframes k { 0% { opacity: 0; } to { opacity: 1; } }';
  expect(gateHover(frames)).toBe(frames);
});

test('comments and quoted braces do not confuse it', () => {
  const out = squash(gateHover("/* a { b } */ .a::after { content: '}'; } .b:hover { x: 1; }"));
  expect(out).toBe(
    "..a::after { content: '}'; } @media (hover: hover) { .b:hover { x: 1; } }".replace('..', '.'),
  );
});

test('the base sheet keeps its braces balanced and has no ungated hover left', () => {
  const out = gateHover(`${BASE_CSS}\n.x:hover { y: 1; }`);
  expect(out.split('{').length).toBe(out.split('}').length);
  const ungated = out.replace(/@media \(hover: hover\) \{[^{}]*\{[^{}]*\}\s*\}/g, '');
  expect(ungated).not.toContain(':hover');
});
