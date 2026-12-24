import assert from 'node:assert/strict';
import { test } from 'vitest';
import { severalIconOnly, touchHint } from '@/features/plan-editor/domain/edit-hints.utils';

test('placing a piece names it', () => {
  assert.match(
    touchHint({ view: 'furniture', tool: 'add:sofa', placingLabel: 'Sofa', selected: false }),
    /Sofa/,
  );
});

test('a drag in progress gives a different hint per gesture', () => {
  const hint = (gesture: 'move' | 'elev') =>
    touchHint({ view: 'furniture', tool: 'select', selected: true, gesture });
  assert.notEqual(hint('move'), hint('elev'));
});

test('every plan tool has a hint and an unknown tool falls back to select', () => {
  const select = touchHint({ view: 'plan', tool: 'select', selected: false });
  for (const t of [
    'select',
    'wall',
    'room',
    'door',
    'window',
    'pillar',
    'paint',
    'stairwell',
    'garden',
    'lines',
    'ruler',
    'annotate',
  ])
    assert.ok(touchHint({ view: 'plan', tool: t, selected: false }).length > 0);
  for (const t of ['ruler', 'annotate'])
    assert.notEqual(touchHint({ view: 'plan', tool: t, selected: false }), select); // their own sentence, not the fallback
  assert.equal(
    touchHint({ view: 'plan', tool: 'nope', selected: false }),
    touchHint({ view: 'plan', tool: 'select', selected: false }),
  );
});

test('Link mode hints differ before and after selecting', () => {
  assert.notEqual(
    touchHint({ view: 'ha', tool: 'select', selected: false }),
    touchHint({ view: 'ha', tool: 'select', selected: true }),
  );
});

test('Link mode while connecting asks for the source first', () => {
  const connect = touchHint({ view: 'ha', tool: 'select', selected: true, connect: true });
  assert.notEqual(connect, touchHint({ view: 'ha', tool: 'select', selected: true }));
});

test('furniture view: paint, then placing, then gestures, then pick through, then selection', () => {
  const f = (c: Partial<Parameters<typeof touchHint>[0]>) =>
    touchHint({ view: 'furniture', tool: 'select', selected: false, ...c });
  assert.notEqual(f({ tool: 'paint' }), f({}));
  assert.match(f({ tool: 'add:lamp' }), /piece/); // no label: a generic name
  assert.notEqual(f({ gesture: 'rotate' }), f({ gesture: 'move' }));
  assert.notEqual(f({ passThrough: true }), f({}));
  assert.equal(f({ passThrough: true, gesture: 'move' }), f({ gesture: 'move' })); // a drag in progress outranks pick through
  assert.notEqual(f({ selected: true }), f({}));
});

test('Select several shrinks to its icon only while a piece is selected, so the quick buttons keep the room', () => {
  assert.equal(severalIconOnly(true, false), true);
  assert.equal(severalIconOnly(false, false), false, 'with nothing selected it keeps its word');
  assert.equal(severalIconOnly(true, true), false, 'Done keeps its word');
});
