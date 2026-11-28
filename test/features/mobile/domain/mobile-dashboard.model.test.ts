import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  MAX_CARDS,
  cleanView,
  MAX_ENTITIES,
  allCards,
  cardSpan,
  cleanMobileCards,
  cleanMobileDashboard,
  moveCard,
  newCard,
  type MobileCardKind,
} from '@/features/mobile/domain/mobile-dashboard.model';
import {
  MOBILE_CARDS,
  MOBILE_KINDS,
  cardOption,
  parseShortcut,
} from '@/features/mobile/domain/mobile-cards.utils';
import {
  COALESCE_MS,
  diffDraft,
  draftOf,
  emptyHistory,
  recordEdit,
  redoStep,
  undoStep,
} from '@/features/mobile/domain/mobile-history.utils';
import { MOBILE_TEMPLATES, buildTemplate } from '@/features/mobile/domain/mobile-templates.utils';

test('anything becomes a valid dashboard (fuzz)', () => {
  const junk: unknown[] = [
    null,
    undefined,
    0,
    'x',
    [],
    {},
    { cards: 'no' },
    { cards: [null, 1, 'a', { kind: 'nope' }] },
    { columns: 9, icon: 'BAD ICON', name: '<b>\u0000</b>', planId: -3, accent: 'red', density: 5 },
  ];
  for (const j of junk) {
    const d = cleanMobileDashboard(j);
    assert.ok(
      [1, 2, 3, 4].includes(d.columns) &&
        d.name.length > 0 &&
        allCards(d).length === 0 &&
        d.tabs.length === 1 &&
        d.icon === 'house' &&
        d.planId === null,
    );
  }
});

test('cards keep only valid parts and stay bounded', () => {
  const many = Array.from({ length: 100 }, () => ({
    kind: 'lights',
    entities: Array.from({ length: 200 }, (_, i) => `light.l${i}`),
  }));
  const cards = cleanMobileCards(many);
  assert.equal(cards.length, MAX_CARDS);
  assert.equal(cards[0].entities?.length, MAX_ENTITIES);
  assert.equal(new Set(cards.map((c) => c.id)).size, MAX_CARDS, 'every card has its own id');
  const [c] = cleanMobileCards([
    {
      id: 'A b',
      kind: 'lights',
      title: ' Hi <i> ',
      size: 3,
      entities: ['light.a', 'light.a', 'Light.B', 'x', 5, 'sensor.t'],
      roomIds: ['k'],
      options: { slider: false, junk: 1, layout: 'grid' },
    },
  ]);
  assert.deepEqual(
    { ...c, id: '' },
    {
      id: '',
      kind: 'lights',
      title: 'Hi i',
      size: 3,
      entities: ['light.a', 'sensor.t'],
      options: { slider: false },
    },
  );
  assert.deepEqual(
    cleanMobileCards([{ kind: 'rooms', size: 3 }, { kind: 'hax' }]).map((x) => [x.kind, x.size]),
    [['rooms', 2]],
    'a size the kind does not offer falls back',
  );
});

test('every kind has a coherent registry entry; options read back with defaults', () => {
  for (const k of MOBILE_KINDS) {
    const s = MOBILE_CARDS[k as MobileCardKind];
    assert.ok(s.sizes.includes(s.defaultSize) && s.label && s.hint && s.icon);
    assert.equal(newCard(k).size, s.defaultSize);
  }
  assert.equal(cardOption({ kind: 'lights', options: undefined }, 'slider'), true);
  assert.equal(cardOption({ kind: 'lights', options: { slider: false } }, 'slider'), false);
  assert.equal(cardOption({ kind: 'lights', options: { slider: 'x' as never } }, 'slider'), true);
  assert.equal(cardOption({ kind: 'lights' }, 'nope'), undefined);
  assert.equal(
    cleanMobileCards([{ kind: 'cameras', options: { refresh: 99999 } }])[0].options?.refresh,
    300,
  );
});

test('shortcut tokens, spans and moves', () => {
  assert.deepEqual(parseShortcut('mobile:12'), { to: 'mobile', id: 12 });
  assert.deepEqual(parseShortcut('room:kitchen'), { to: 'room', id: 'kitchen' });
  assert.equal(parseShortcut('mobile:x'), null);
  assert.equal(parseShortcut('evil'), null);
  assert.equal(cardSpan({ size: 4 }, 2), 2);
  assert.deepEqual(moveCard([1, 2, 3], 0, 2), [2, 3, 1]);
  const same = [1, 2];
  assert.equal(moveCard(same, 1, 5), same);
});

test("templates build valid cards; the Rooms card lists the plan's rooms", () => {
  for (const t of MOBILE_TEMPLATES) {
    const b = buildTemplate(t.id, [{ id: 'r1', name: 'Hall' }]);
    assert.deepEqual(
      b.tabs.map((x) => cleanMobileCards(x.cards)),
      b.tabs.map((x) => x.cards),
    );
    assert.equal(allCards(b).length === 0, t.id === 'blank');
  }
  assert.deepEqual(allCards(buildTemplate('rooms', [{ id: 'r1', name: 'Hall' }]))[0].roomIds, [
    'r1',
  ]);
  assert.equal(allCards(buildTemplate('rooms'))[0].roomIds, undefined);
  assert.deepEqual(
    allCards(
      buildTemplate('rooms', [
        { id: 'r1', name: 'Bedroom' },
        { id: 'r2', name: 'Alcove', parent: 'r1' },
      ]),
    )[0].roomIds,
    ['r1'],
    'an alcove is part of its room',
  );
});

test('history: steps, coalescing typing, redo cleared by a new edit', () => {
  const base = cleanMobileDashboard({ name: 'A' });
  const a = draftOf(base);
  const b = { ...a, name: 'AB' };
  const c = { ...a, name: 'ABC' };
  assert.deepEqual(diffDraft(a, b), { name: 'AB' });
  assert.deepEqual(diffDraft(a, { ...a }), {});
  let h = recordEdit(emptyHistory(), a, 'name', 0);
  h = recordEdit(h, b, 'name', COALESCE_MS - 1);
  assert.equal(h.past.length, 1, 'typing is one step');
  h = recordEdit(h, c, 'columns', 5000);
  assert.equal(h.past.length, 2);
  const u = undoStep(h, { ...c, columns: 3 })!;
  assert.equal(u.draft, c);
  const r = redoStep(u.history, c)!;
  assert.equal(r.draft.columns, 3);
  assert.equal(recordEdit(u.history, c, 'icon', 9000).future.length, 0);
  assert.equal(undoStep(emptyHistory(), a), null);
});

test('table and weather cards, and the dashboard view', () => {
  const [t, w] = cleanMobileCards([
    {
      kind: 'table',
      size: 3,
      entities: ['sensor.a'],
      options: { colChanged: true, sort: 'changed', density: 'x', colState: true },
    },
    { kind: 'weather', options: { forecast: 'hourly', days: 99, detail: false } },
  ]);
  assert.deepEqual(
    [t.kind, t.size, t.options],
    ['table', 4, { colChanged: true, sort: 'changed' }],
    'an unoffered size falls back; defaults are not stored',
  );
  assert.deepEqual(w.options, { forecast: 'hourly', days: 7, detail: false });
  assert.equal(cardOption(w, 'days'), 7);
  assert.equal(cardOption({ kind: 'table' }, 'colState'), true);
  assert.deepEqual(['table', 'both', 'cards', 'x', null].map(cleanView), [
    'table',
    'both',
    'cards',
    'cards',
    'cards',
  ]);
  assert.equal(cleanMobileDashboard({ view: 'both' }).view, 'both');
  assert.equal(cleanMobileDashboard({}).view, 'cards');
  assert.deepEqual(
    [
      buildTemplate('sensors-table').view,
      allCards(buildTemplate('sensors-table')).map((c) => c.kind),
      buildTemplate('overview').view,
      buildTemplate('blank').view,
    ],
    ['table', ['weather', 'table'], 'both', 'cards'],
  );
});
