import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  DEFAULT_STYLE,
  MAX_CARDS,
  MAX_CARD_PAD,
  MAX_TABS,
  MAX_TOTAL_CARDS,
  allCards,
  cardCssVars,
  cleanMobileCards,
  cleanMobileConfig,
  cleanMobileDashboard,
  cleanMobileStyle,
  cssVarsOf,
  type MobileCard,
  type MobileTab,
} from '@/features/mobile/domain/mobile-dashboard.model';
import { MOBILE_CARDS, MOBILE_KINDS } from '@/features/mobile/domain/mobile-cards.utils';
import {
  diffDraft,
  draftOf,
  emptyHistory,
  recordEdit,
  undoStep,
} from '@/features/mobile/domain/mobile-history.utils';
import {
  addTab,
  canEmbed,
  duplicateTab,
  editCard,
  editTab,
  embedAllowed,
  embedIdsOf,
  embedOf,
  moveCardToTab,
  moveTab,
  newTab,
  presetOf,
  removeTab,
  STYLE_PRESETS,
  tabById,
  withoutEmbed,
} from '@/features/mobile/domain/mobile-tabs.utils';
import { MOBILE_TEMPLATES, buildTemplate } from '@/features/mobile/domain/mobile-templates.utils';

const card = (id: string, kind: MobileCard['kind'] = 'lights'): MobileCard => ({
  id,
  kind,
  size: 2,
});
const tab = (id: string, ...cards: MobileCard[]): MobileTab => ({
  id,
  name: id,
  icon: 'house',
  cards,
});

test('a dashboard saved before tabs becomes one tab named after it', () => {
  const d = cleanMobileDashboard({
    id: 3,
    name: 'Rooms',
    icon: 'cabin',
    cards: [{ id: 'a', kind: 'lights' }, { id: 'b', kind: 'rooms' }, { kind: 'nope' }],
    accent: 'pink',
  });
  assert.equal(d.tabs.length, 1);
  assert.deepEqual(
    [d.tabs[0].name, d.tabs[0].icon, d.tabs[0].cards.map((c) => c.id)],
    ['Rooms', 'cabin', ['a', 'b']],
  );
  assert.deepEqual(
    [d.layout, d.motion, d.style, d.accent],
    ['tabs', 'full', DEFAULT_STYLE, 'pink'],
  );
  // the same through a row's `config` object, as the database holds it
  assert.deepEqual(
    cleanMobileDashboard({ name: 'Rooms', config: { cards: [{ kind: 'lights' }] } }).tabs[0].name,
    'Rooms',
  );
  // saving what came out is stable
  assert.deepEqual(cleanMobileDashboard(d).tabs, d.tabs);
  // a long name is cut to a tab name
  assert.ok(cleanMobileDashboard({ name: 'x'.repeat(60), cards: [] }).tabs[0].name.length <= 24);
});

test('tabs: bounded, unique ids, never none, names made up', () => {
  const many = Array.from({ length: 30 }, (_, i) => ({
    id: 'same',
    name: i % 2 ? '' : ` T${i} `,
    icon: 'BAD',
    cards: Array.from({ length: 60 }, () => ({ kind: 'note' })),
  }));
  const d = cleanMobileDashboard({ tabs: many });
  assert.equal(d.tabs.length, MAX_TABS);
  assert.equal(new Set(d.tabs.map((t) => t.id)).size, MAX_TABS);
  assert.ok(d.tabs.every((t) => t.cards.length <= MAX_CARDS && t.name && t.icon === 'house'));
  assert.equal(allCards(d).length, MAX_TOTAL_CARDS, 'the whole dashboard is bounded too');
  assert.equal(
    new Set(allCards(d).map((c) => c.id)).size,
    MAX_TOTAL_CARDS,
    'card ids are unique across tabs',
  );
  for (const junk of [null, 5, 'x', [], {}, { tabs: [] }, { tabs: [null, 1, 'a'] }, { tabs: 'no' }])
    assert.equal(cleanMobileConfig(junk).tabs.length, 1);
});

test('style: clamped, defaults, CSS variables', () => {
  assert.deepEqual(cleanMobileStyle(null), DEFAULT_STYLE);
  assert.deepEqual(
    cleanMobileStyle({ padding: 999, gap: -4, radius: 12.6, cardPad: 'x', glass: 'yes', glow: 7 }),
    { padding: 40, gap: 0, radius: 13, cardPad: DEFAULT_STYLE.cardPad, glass: false, glow: 0 },
  );
  assert.deepEqual(cleanMobileStyle({ glass: true, glow: 2 }).glow, 2);
  assert.deepEqual(
    cssVarsOf({ padding: 20, gap: 8, radius: 24, cardPad: 6, glass: true, glow: 1 }),
    {
      '--mv-page': '20px',
      '--mv-gap': '8px',
      '--mv-radius': '24px',
      '--mv-pad': '6px',
      '--mv-glass': '1',
      '--mv-glow': '1',
    },
  );
  assert.deepEqual(cardCssVars({}), {});
  assert.deepEqual(cardCssVars({ pad: 0 }), { '--mv-pad': '0px' });
  assert.equal(cleanMobileCards([{ kind: 'lights', pad: 99 }])[0].pad, MAX_CARD_PAD);
  assert.equal(cleanMobileCards([{ kind: 'lights', pad: 'x', accent: 'red' }])[0].pad, undefined);
  assert.equal(cleanMobileCards([{ kind: 'lights', accent: 'violet' }])[0].accent, 'violet');
  for (const p of STYLE_PRESETS) assert.deepEqual(cleanMobileStyle(p.style), p.style, p.id);
  assert.equal(presetOf(DEFAULT_STYLE), 'balanced');
  assert.equal(presetOf({ ...DEFAULT_STYLE, gap: 11 }), null);
});

test('layout and motion fall back to tabs and full', () => {
  assert.deepEqual(
    [
      cleanMobileDashboard({ layout: 'split', motion: 'calm' }).layout,
      cleanMobileDashboard({ layout: 'split', motion: 'calm' }).motion,
    ],
    ['split', 'calm'],
  );
  assert.deepEqual(
    [
      cleanMobileDashboard({ layout: 'grid', motion: 3 }).layout,
      cleanMobileDashboard({ layout: 'grid', motion: 3 }).motion,
    ],
    ['tabs', 'full'],
  );
});

test('new kinds keep only what they know', () => {
  const [g, ga, st, cl, em, pr] = cleanMobileCards([
    {
      kind: 'graph',
      entities: Array.from({ length: 9 }, (_, i) => `sensor.s${i}`),
      options: { range: '7d', chart: 'bars', smooth: false, stack: true, junk: 1 },
    },
    {
      kind: 'gauge',
      entities: ['sensor.a', 'sensor.b'],
      options: { min: -500000, max: 40, zones: 'good-low', style: 'ring' },
    },
    { kind: 'stat', entities: ['sensor.a'], options: { delta: false } },
    { kind: 'clock', options: { seconds: true, hour12: '13', tz: 'Not/AZone' } },
    { kind: 'embed', entities: ['light.x'], options: { dashboard: 7, tab: 't1' } },
    { kind: 'presence', entities: ['person.a'], options: { variant: 'compact', timeline: false } },
  ]);
  assert.equal(g.entities?.length, 6);
  assert.deepEqual(g.options, { range: '7d', chart: 'bars', smooth: false, stack: true });
  assert.deepEqual(
    [ga.entities, ga.options],
    [['sensor.a'], { min: -100000, max: 40, zones: 'good-low', style: 'ring' }],
  );
  assert.deepEqual(st.options, { delta: false });
  assert.deepEqual(cl.options, { seconds: true }, 'an unknown choice is dropped');
  assert.deepEqual(
    [em.entities, em.options, embedOf(em)],
    [undefined, { dashboard: 7, tab: 't1' }, { id: 7, tab: 't1' }],
  );
  assert.deepEqual(pr.options, { variant: 'compact', timeline: false });
  assert.equal(embedOf(card('x', 'lights')), null);
  assert.equal(embedOf({ kind: 'embed', options: undefined }), null);
});

test('registry: sizes, defaults and hidden options are coherent', () => {
  for (const k of MOBILE_KINDS) {
    const s = MOBILE_CARDS[k];
    assert.ok(s.sizes.includes(s.defaultSize), k);
    for (const o of s.options) {
      if (o.type === 'select')
        assert.ok(
          o.choices.some((c) => c.value === o.default),
          `${k}.${o.key}`,
        );
      if (o.type === 'number') assert.ok(o.default >= o.min && o.default <= o.max, `${k}.${o.key}`);
    }
  }
  for (const k of ['graph', 'gauge', 'stat', 'energyflow', 'presence', 'clock', 'embed'] as const)
    assert.ok(MOBILE_KINDS.includes(k), k);
  assert.equal(MOBILE_CARDS.embed.needs, 'dashboard');
  assert.ok(MOBILE_CARDS.embed.options.every((o) => o.hidden));
});

test('tab editing helpers are immutable and guarded', () => {
  const tabs = [tab('a', card('1'), card('2')), tab('b', card('3'))];
  const n = newTab(tabs);
  assert.equal(n.name, 'Tab 3');
  const added = addTab(tabs, n);
  assert.deepEqual(
    added.map((t) => t.id),
    ['a', 'b', n.id],
  );
  assert.equal(tabs.length, 2, 'the input is untouched');
  assert.equal(
    addTab(
      Array.from({ length: MAX_TABS }, (_, i) => tab(`t${i}`)),
      n,
    ).length,
    MAX_TABS,
  );
  assert.deepEqual(
    removeTab(tabs, 'a').map((t) => t.id),
    ['b'],
  );
  assert.equal(removeTab([tab('only')], 'only').length, 1, 'the last tab stays');
  assert.equal(removeTab(tabs, 'zzz'), tabs);
  const renamed = editTab(tabs, 'b', { name: ' Energy <b> ', icon: 'lightning' });
  assert.deepEqual([renamed[1].name, renamed[1].icon], ['Energy b', 'lightning']);
  assert.equal(editTab(tabs, 'b', { name: '   ' })[1].name, 'b', 'a blank name is ignored');
  assert.deepEqual(
    moveTab(tabs, 0, 1).map((t) => t.id),
    ['b', 'a'],
  );
  assert.equal(tabById(tabs, 'b').id, 'b');
  assert.equal(tabById(tabs, 'gone').id, 'a');
  assert.equal(tabById(tabs, null).id, 'a');
});

test('duplicating a tab gives new ids everywhere', () => {
  const tabs = [tab('a', card('1'), card('2')), tab('b')];
  const out = duplicateTab(tabs, 'a');
  assert.equal(out.length, 3);
  assert.equal(out[1].name, 'a copy');
  assert.equal(new Set(allCards({ tabs: out }).map((c) => c.id)).size, 4);
  assert.equal(duplicateTab(tabs, 'nope'), tabs);
});

test('moving a card to another tab', () => {
  const tabs = [tab('a', card('1'), card('2')), tab('b', card('3'))];
  const m = moveCardToTab(tabs, '1', 'b', 0);
  assert.deepEqual(
    m.map((t) => t.cards.map((c) => c.id)),
    [['2'], ['1', '3']],
  );
  assert.deepEqual(
    moveCardToTab(tabs, '2', 'b').map((t) => t.cards.map((c) => c.id)),
    [['1'], ['3', '2']],
  );
  assert.deepEqual(
    moveCardToTab(tabs, '1', 'a', 1)[0].cards.map((c) => c.id),
    ['2', '1'],
    'same tab = reorder',
  );
  assert.equal(moveCardToTab(tabs, '1', 'a'), tabs);
  assert.equal(moveCardToTab(tabs, 'nope', 'b'), tabs);
  assert.equal(moveCardToTab(tabs, '1', 'nope'), tabs);
  const full = [
    tab('a', card('x')),
    tab('b', ...Array.from({ length: MAX_CARDS }, (_, i) => card(`f${i}`))),
  ];
  assert.equal(moveCardToTab(full, 'x', 'b'), full, 'a full tab refuses');
  const e = editCard(tabs, '3', { title: 'Hi', size: 4 });
  assert.deepEqual([e[1].cards[0].title, e[1].cards[0].size, e[1].cards[0].id], ['Hi', 4, '3']);
  assert.equal(e[0], tabs[0], 'other tabs are not copied');
});

test('embed: runtime guard and picker guard', () => {
  assert.equal(embedAllowed([1], 2), true);
  assert.equal(embedAllowed([1], 1), false, 'itself');
  assert.equal(embedAllowed([1, 2], 3), true, 'two levels deep');
  assert.equal(embedAllowed([1, 2, 3], 4), false, 'three is too deep');
  assert.equal(embedAllowed([1, 2], 1), false, 'a loop');
  const graph: Record<number, number[]> = { 1: [], 2: [3], 3: [], 4: [5], 5: [6], 6: [], 7: [1] };
  const at = (id: number) => graph[id] ?? [];
  assert.equal(canEmbed(1, 1, at), false);
  assert.equal(canEmbed(1, 0, at), false);
  assert.equal(canEmbed(1, 2, at), true, 'host -> 2 -> 3 is two levels');
  assert.equal(canEmbed(1, 4, at), false, 'host -> 4 -> 5 -> 6 is three');
  assert.equal(canEmbed(3, 2, at), false, '2 embeds 3: that would loop');
  assert.equal(canEmbed(1, 7, at), false, '7 embeds 1: that would loop');
  assert.equal(canEmbed(9, 1, at), true);
  const loopy: Record<number, number[]> = { 2: [3], 3: [2] };
  assert.equal(
    canEmbed(1, 2, (id) => loopy[id] ?? []),
    false,
    'an existing loop below the target',
  );
});

test('embed cards that point at a dashboard are cleared and listed', () => {
  const e = (id: string, dash: number): MobileCard => ({
    id,
    kind: 'embed',
    size: 4,
    options: { dashboard: dash, tab: 't' },
  });
  const tabs = [tab('a', e('1', 5), card('2')), tab('b', e('3', 6), e('4', 5))];
  assert.deepEqual(embedIdsOf({ tabs }), [5, 6]);
  const out = withoutEmbed(tabs, 5);
  assert.deepEqual(
    out.flatMap((t) => t.cards).map((c) => embedOf(c)?.id ?? 0),
    [0, 0, 6, 0],
  );
  assert.equal(withoutEmbed(tabs, 99), tabs);
});

test('every template is valid, unique and fits the limits', () => {
  const ids = MOBILE_TEMPLATES.map((t) => t.id);
  for (const id of ['command-center', 'energy', 'presence'])
    assert.ok(ids.includes(id as never), id);
  for (const t of MOBILE_TEMPLATES) {
    const b = buildTemplate(t.id);
    assert.ok(
      b.tabs.length >= 1 && b.tabs.length <= MAX_TABS && allCards(b).length <= MAX_TOTAL_CARDS,
      t.id,
    );
    assert.equal(new Set(allCards(b).map((c) => c.id)).size, allCards(b).length, `${t.id} ids`);
    assert.deepEqual(
      cleanMobileConfig({ tabs: b.tabs, layout: b.layout, style: b.style, motion: b.motion }).tabs,
      b.tabs,
      `${t.id} is already clean`,
    );
  }
  const cc = buildTemplate('command-center');
  assert.deepEqual(
    cc.tabs.map((t) => t.name),
    ['Home', 'Energy', 'People', 'Climate', 'Sensors'],
  );
  assert.equal(cc.name, 'Command Center');
  assert.equal(cc.layout, 'split');
  assert.ok(buildTemplate('energy').tabs[0].cards.some((c) => c.kind === 'energyflow'));
  assert.ok(buildTemplate('presence').tabs[0].cards.some((c) => c.kind === 'presence'));
  assert.equal(buildTemplate('blank').tabs[0].cards.length, 0);
});

test('history: tab, style, layout and motion edits are undoable steps', () => {
  const base = cleanMobileDashboard({ name: 'A', cards: [{ id: 'c1', kind: 'lights' }] });
  const a = draftOf(base);
  const moved = { ...a, tabs: addTab(a.tabs, newTab(a.tabs, 'Energy')) };
  const styled = {
    ...moved,
    style: { ...moved.style, gap: 20 },
    layout: 'split' as const,
    motion: 'calm' as const,
  };
  assert.deepEqual(Object.keys(diffDraft(a, styled)).sort(), ['layout', 'motion', 'style', 'tabs']);
  assert.deepEqual(Object.keys(diffDraft(moved, styled)).sort(), ['layout', 'motion', 'style']);
  let h = recordEdit(emptyHistory(), a, 'tabs', 0);
  h = recordEdit(h, moved, 'style,layout,motion', 5000);
  const u1 = undoStep(h, styled)!;
  assert.equal(u1.draft, moved);
  assert.equal(undoStep(u1.history, moved)!.draft, a);
});
