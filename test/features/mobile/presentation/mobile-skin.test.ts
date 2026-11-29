// The look model and the stylesheets meet in two places: the `data-ml-*` attributes and the card styles / backgrounds / navigation kinds a look may name. These checks read the
// stylesheets as text and hold them to the model, so adding a card style, a background or a nav kind to the model without drawing it fails here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import {
  BACKGROUND_KINDS,
  CARD_STYLES,
  CORNERS,
  HERO_STYLES,
  NAV_KINDS,
} from '@/features/mobile/domain/mobile-look.model';
import { lookAttrs, lookCssVars } from '@/features/mobile/domain/mobile-look-css.utils';
import { resolveLook } from '@/features/mobile/domain/mobile-look-resolve.utils';

const DIR = new URL('../../../../src/features/mobile/presentation/', import.meta.url);
const css = (name: string) =>
  readFileSync(new URL(name, DIR), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const SKIN = css('mobile-skin.css');
const CARDS = css('mobile-skin-cards.css');
const BACKDROP = css('mobile-backdrop.css');
const NAV = css('mobile-nav.css');
const HERO = css('mobile-hero.css');
const ALL = [SKIN, CARDS, BACKDROP, NAV, HERO, css('mobile-press.css')].join('\n');
const look = resolveLook(undefined);

test('every card style of the model has a rule', () => {
  for (const style of CARD_STYLES)
    assert.match(
      CARDS,
      new RegExp(`\\.mv-card\\[data-ml-card='${style}'\\]`),
      `card style ${style}`,
    );
});

test('every background kind is drawn (the base gradient, or a layer of its own)', () => {
  const own: Record<(typeof BACKGROUND_KINDS)[number], RegExp> = {
    solid: /data-kind='solid'/,
    gradient: /\.mvb \{[^}]*linear-gradient/,
    mesh: /\.mvb-blob/,
    aurora: /\.mvb-rib/,
    grid: /\.mvb-floor/,
    noise: /data-kind='noise'/,
    stars: /\.mvb-stars/,
    weather: /data-kind='weather'/,
    photo: /\.mvb-photo/,
  };
  for (const kind of BACKGROUND_KINDS) assert.match(BACKDROP, own[kind], `background ${kind}`);
});

test('every navigation kind and hero style is styled (bar lives in mobile-layout.css)', () => {
  for (const kind of NAV_KINDS.filter((k) => k !== 'bar'))
    assert.match(NAV, new RegExp(`data-nav='${kind}'`), `nav ${kind}`);
  assert.match(css('mobile-layout.css'), /\.mv-tabs \{/);
  for (const style of HERO_STYLES.filter((s) => s !== 'big' && s !== 'none'))
    assert.match(HERO, new RegExp(`data-style='${style}'`), `hero ${style}`);
});

test('cut corners and squircles have rules', () => {
  for (const corner of CORNERS.filter((c) => c === 'squircle' || c === 'cut'))
    assert.match(SKIN, new RegExp(`data-ml-corners='${corner}'`));
});

test('every data-ml-* attribute and --ml-* variable the stylesheets read is one the look emits', () => {
  const attrs = new Set(Object.keys(lookAttrs(look)));
  const vars = new Set(Object.keys(lookCssVars(look)));
  for (const m of ALL.matchAll(/\[(data-ml-[a-z-]+)/g))
    assert.ok(attrs.has(m[1]), `${m[1]} is not emitted by lookAttrs`);
  // --ml-cursor-layer and --ml-sh are private to the card rules; --ml-photo exists only while the look has a photo; the rest come from lookCssVars
  const own = ['--ml-cursor-layer', '--ml-sh', '--ml-photo'];
  for (const m of ALL.matchAll(/var\((--ml-[a-z0-9-]+)/g))
    assert.ok(vars.has(m[1]) || own.includes(m[1]), `${m[1]} is not emitted by lookCssVars`);
});

test('colours are never written in the skin: they come from the look (rgb() with a look variable, or neutral black and white for shadows)', () => {
  for (const [name, source] of [
    ['mobile-skin.css', SKIN],
    ['mobile-hero.css', HERO],
  ] as const) {
    const hex = source.match(/#[0-9a-f]{3,8}\b/gi) ?? [];
    // the status colours of the two schemes (ok, warn, bad, info) are the only literal colours of the skin
    assert.ok(hex.length <= 16, `${name} has ${hex.length} literal hex colours`);
  }
});

test('motion in the backdrop and the card rims only runs at full motion with a moving look', () => {
  for (const m of BACKDROP.matchAll(/(\[data-motion\][^{]*)\{[^}]*animation:/g))
    assert.match(m[1], /data-ml-still='0'/, `${m[1].trim()} must respect a still look`);
  assert.match(
    CARDS,
    /\.mv\[data-mlevel='full'\]\[data-ml-still='0'\] \.mv-card\[data-ml-card='neon'\]::after/,
  );
});
