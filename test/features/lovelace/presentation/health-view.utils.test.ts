import { expect, test } from 'vitest';
import { HEALTH_SPEC } from '@/features/lovelace/domain/doshy-health.spec';
import { discoverHealth, peopleIn } from '@/features/lovelace/domain/health.adapter';
import { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import type { HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import type { Variant } from '@/features/lovelace/domain/lovelace-health-config.utils';
import { personView } from '@/features/lovelace/domain/lovelace-health-model.utils';
import { trendOf, type TrendView } from '@/features/lovelace/domain/lovelace-health-trend.utils';
import { healthHtml, type HealthModel } from '@/features/lovelace/presentation/health-view.utils';
import { NOW, states } from '@test/features/lovelace/health.fixture';

const hassStates = states as unknown as HassStates;
const disc = discoverHealth(states, undefined, peopleIn(states));
const PEOPLE = ['person.ioana', 'person.radu', 'person.mara', 'person.tom'];

function render(
  cfg: Record<string, unknown>,
  variant: Variant,
  hidden: boolean,
  people = PEOPLE,
  reveal = hidden,
): string {
  const ctx = new CardContext({ type: 'custom:doshy-health', ...cfg }, hassStates, HEALTH_SPEC, {
    stateIcon: false,
    jinja: new Map(),
    wanted: new Map(),
  });
  const views = people.flatMap((id) => {
    const health = disc.people.find((p) => p.person.entity === id);
    return health
      ? [
          personView(
            { health, states, person: states[id] as never, loose: disc.unassigned },
            { system: 'metric', goals: {}, now: NOW, hidden, variant, metrics: [] },
          ),
        ]
      : [];
  });
  const steps = views[0]?.byMetric.steps;
  const hr = views[0]?.byMetric.heart_rate;
  const trends: Record<string, TrendView> =
    !hidden && steps && hr
      ? {
          'person.ioana|steps': trendOf({
            metric: 'steps',
            entity: steps.entity,
            points: [{ t: NOW - 86_400_000, v: 6000 }],
            unit: 'steps',
            period: 'week',
            system: 'metric',
            now: NOW,
            height: 64,
          }),
          'person.ioana|heart_rate': trendOf({
            metric: 'heart_rate',
            entity: hr.entity,
            points: [{ t: NOW - 86_400_000, v: 63 }],
            unit: 'bpm',
            period: 'week',
            system: 'metric',
            now: NOW,
            height: 64,
          }),
        }
      : {};
  const model: HealthModel = {
    people: views,
    variant,
    layout: 'row',
    trends,
    history: 'ready',
    revealable: reveal,
    failed: new Set(),
    sleepGoal: { 'person.ioana': 'of 8 h' },
  };
  return healthHtml(ctx, cfg, model);
}

const VARIANTS: Variant[] = ['rings', 'summary', 'sleep', 'trend', 'compact'];

test('every variant draws every kind of person (data, silent, nothing) without throwing, with the footnote', () => {
  for (const v of VARIANTS) {
    const html = render({}, v, false);
    expect(html, v).toContain('class="hc ');
    expect(html, v).toContain('For information only, not medical advice.');
    expect(html, v).toContain('No health sensors found for Tom.');
  }
  expect(render({ show_footer: false }, 'rings', false)).not.toContain('not medical advice');
});

test('the visible card carries the values the owner chose to show', () => {
  const rings = render({}, 'rings', false, ['person.ioana']);
  expect(rings).toContain('7,412');
  expect(rings).toContain('of 8,000');
  expect(render({}, 'summary', false, ['person.ioana'])).toContain('7 h 21 min');
  expect(render({}, 'sleep', false, ['person.ioana'])).toContain('Deep 1 h 14 min');
  expect(render({}, 'trend', false, ['person.ioana'])).toContain('Average');
});

test('hidden: no value, goal, stage, activity or tap target leaks into the markup, in any variant', () => {
  for (const v of VARIANTS) {
    const html = render({ hide_values: true }, v, true, ['person.ioana', 'person.radu']);
    expect(html, v).not.toMatch(
      /7,412|7412|5\.61|441|4,210|4210|3\.12|7 h|Walking|Still|of 8,000|Deep 1|1 h 14/,
    );
    expect(html, v).not.toContain('data-entity="sensor.');
    expect(html, v).toContain('Show values');
    expect(html, v).toContain('data-reveal="person.ioana"');
  }
});

test('a text template on a numeral cannot read a hidden value back in, but works when shown', () => {
  const cfg = {
    elements: {
      numeral: { text: '{{ states("sensor.ioanas_iphone_health_steps") }} steps today' },
    },
  };
  const hidden = render(cfg, 'summary', true, ['person.ioana']);
  expect(hidden).not.toContain('7412');
  const shown = render(cfg, 'summary', false, ['person.ioana']);
  expect(shown).toContain('7412 steps today');
});

test('the Show values button exists only when the card hides values, and says Hide values once shown', () => {
  expect(render({}, 'rings', false, ['person.ioana'], false)).not.toContain('data-reveal');
  const shown = render({ hide_values: true }, 'rings', false, ['person.ioana'], true);
  expect(shown).toContain('Hide values');
  expect(shown).toContain('7,412');
});

test('a rule by entity restyles one ring and an element setting reaches the markup', () => {
  const html = render(
    {
      elements: { ring_steps: { color: '#112233' }, name: { font_size: 21 } },
      rules: [
        {
          entity: 'sensor.ioanas_iphone_health_steps',
          operator: '>',
          value: 5000,
          element: 'ring_distance',
          style: { color: '#445566' },
        },
      ],
    },
    'rings',
    false,
    ['person.ioana'],
  );
  expect(html).toContain('--dc-c:#112233');
  expect(html).toContain('--dc-c:#445566');
  expect(html).toContain('font-size:21px');
});

test('a hidden element is not drawn', () => {
  const html = render(
    { elements: { footer: { visible: false }, ring_track: { visible: false } } },
    'rings',
    false,
    ['person.ioana'],
  );
  expect(html).not.toContain('not medical advice');
  expect(html).not.toContain('hc-track');
});

test('names are escaped', () => {
  const evil = {
    ...states,
    'person.evil': {
      entity_id: 'person.evil',
      state: 'home',
      attributes: { friendly_name: '<img src=x onerror=alert(1)>' },
    },
  } as unknown as typeof states;
  const d = discoverHealth(evil, undefined, peopleIn(evil));
  const health = d.people.find((p) => p.person.entity === 'person.evil');
  if (!health) throw new Error('no person');
  const ctx = new CardContext(
    { type: 'custom:doshy-health' },
    evil as unknown as HassStates,
    HEALTH_SPEC,
    { stateIcon: false, jinja: new Map(), wanted: new Map() },
  );
  const view = personView(
    { health, states: evil, person: undefined },
    { system: 'metric', goals: {}, now: NOW, hidden: false, variant: 'rings', metrics: [] },
  );
  const html = healthHtml(
    ctx,
    {},
    {
      people: [view],
      variant: 'rings',
      layout: 'row',
      trends: {},
      history: 'ready',
      revealable: false,
      failed: new Set(),
      sleepGoal: {},
    },
  );
  expect(html).not.toContain('<img');
  expect(html).toContain('&lt;img');
});

test('no person to show is a plain sentence', () => {
  const ctx = new CardContext({ type: 'custom:doshy-health' }, hassStates, HEALTH_SPEC, {
    stateIcon: false,
    jinja: new Map(),
    wanted: new Map(),
  });
  expect(
    healthHtml(
      ctx,
      {},
      {
        people: [],
        variant: 'rings',
        layout: 'row',
        trends: {},
        history: 'ready',
        revealable: false,
        failed: new Set(),
        sleepGoal: {},
      },
    ),
  ).toContain('Choose a person');
});

test('hidden: a style rule cannot show which side of a limit a value is on', () => {
  const rule = {
    entity: 'sensor.ioanas_iphone_health_steps',
    operator: '>',
    value: 5000,
    element: 'ring_steps',
    style: { color: '#778899' },
  };
  expect(render({ rules: [rule] }, 'rings', false, ['person.ioana'])).toContain('#778899');
  expect(
    render({ rules: [rule], hide_values: true }, 'rings', true, ['person.ioana']),
  ).not.toContain('#778899');
});

test('rings: a ring sensor that went silent is named, not dropped without a word', () => {
  const id = 'sensor.ioanas_iphone_health_steps';
  const quiet = {
    ...states,
    [id]: { ...states[id], state: 'unavailable' },
  } as unknown as typeof states;
  const d = discoverHealth(quiet, undefined, peopleIn(quiet));
  const health = d.people.find((p) => p.person.entity === 'person.ioana');
  if (!health) throw new Error('no person');
  const ctx = new CardContext(
    { type: 'custom:doshy-health' },
    quiet as unknown as HassStates,
    HEALTH_SPEC,
    { stateIcon: false, jinja: new Map(), wanted: new Map() },
  );
  const view = personView(
    { health, states: quiet, person: undefined },
    { system: 'metric', goals: {}, now: NOW, hidden: false, variant: 'rings', metrics: [] },
  );
  const html = healthHtml(
    ctx,
    {},
    {
      people: [view],
      variant: 'rings',
      layout: 'row',
      trends: {},
      history: 'ready',
      revealable: false,
      failed: new Set(),
      sleepGoal: {},
    },
  );
  expect(html).toContain('Not reporting: steps.');
  expect(html).toContain('5.61');
});
