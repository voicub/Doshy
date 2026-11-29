import assert from 'node:assert/strict';
import { test } from 'vitest';
import { cardIcon } from '@/features/mobile/domain/mobile-card-icons.utils';
import { MOBILE_CARDS, cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import { cleanMobileCard } from '@/features/mobile/domain/mobile-dashboard.model';
import { cardGroups } from '@/features/mobile/domain/mobile-config-choices.utils';
import { SquaresFourIcon } from '@phosphor-icons/react';

const NEW = ['floorplan', 'quick', 'ticker'] as const;

test('the new kinds are in the gallery and have a real icon', () => {
  const listed = cardGroups().flatMap((g) => g.kinds);
  for (const k of NEW) {
    assert.ok(listed.includes(k), k);
    assert.notEqual(cardIcon(MOBILE_CARDS[k].icon), SquaresFourIcon, k);
  }
});

test('every variant keeps the old look as its first choice', () => {
  const first: Record<string, string> = {
    rooms: 'tiles',
    lights: 'tiles',
    climate: 'dial',
    scenes: 'tiles',
    media: 'full',
    weather: 'full',
    sensors: 'tiles',
    stat: 'number',
    energyflow: 'diagram',
  };
  for (const [kind, value] of Object.entries(first)) {
    const spec = MOBILE_CARDS[kind as keyof typeof MOBILE_CARDS].options.find(
      (o) => o.key === 'variant',
    );
    assert.ok(spec && spec.type === 'select', kind);
    assert.equal(spec.default, value, kind);
  }
});

test('the new styles survive the sanitiser and an unknown one falls back', () => {
  const keep = (kind: string, variant: string) =>
    cleanMobileCard({ kind, size: 2, options: { variant } })?.options?.variant;
  assert.equal(keep('lights', 'orbs'), 'orbs');
  assert.equal(keep('rooms', 'orbs'), 'orbs');
  assert.equal(keep('climate', 'ring'), 'ring');
  assert.equal(keep('scenes', 'carousel'), 'carousel');
  assert.equal(keep('scenes', 'posters'), 'posters');
  assert.equal(keep('lights', 'sparkly'), undefined);
});

test('a quick actions card takes devices of any kind, the ticker and floor plan take none', () => {
  const q = cleanMobileCard({
    kind: 'quick',
    size: 2,
    entities: ['scene.a', 'light.b', 'switch.c', 'bad id'],
  });
  assert.deepEqual(q?.entities, ['scene.a', 'light.b', 'switch.c']);
  assert.equal(
    cleanMobileCard({ kind: 'ticker', size: 2, entities: ['light.b'] })?.entities,
    undefined,
  );
  assert.equal(
    cleanMobileCard({ kind: 'floorplan', size: 4, entities: ['light.b'] })?.entities,
    undefined,
  );
});

test('options read their defaults and are clamped', () => {
  const t = { kind: 'ticker', options: { max: 99 } } as const;
  assert.equal(cardOption({ kind: 'ticker' }, 'alerts'), true);
  assert.equal(cardOption({ kind: 'ticker' }, 'max'), 5);
  assert.equal(cleanMobileCard({ kind: 'ticker', size: 2, options: t.options })?.options?.max, 20);
  assert.equal(cardOption({ kind: 'floorplan' }, 'glow'), true);
  assert.equal(cardOption({ kind: 'quick' }, 'doshyScenes'), false);
});
