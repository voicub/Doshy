import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { ELEMENT_GROUPS, type CardSpec, type FieldSpec } from '@/features/lovelace/domain/lovelace-spec.model';
import { validateConfig, stubConfig } from '@/features/lovelace/domain/lovelace-schema.utils';

// Every card is described as data; this test holds the whole catalogue to the rules the editor, the validator and the docs rely on.

const modules = import.meta.glob('../../../src/features/lovelace/domain/doshy-*.spec.ts', { eager: true }) as Record<string, Record<string, unknown>>;
const isSpec = (v: unknown): v is CardSpec => !!v && typeof v === 'object' && 'type' in v && 'fields' in v && 'elements' in v;
const specs: { file: string; spec: CardSpec }[] = Object.entries(modules).flatMap(([file, m]) => {
  const found = Object.values(m).filter(isSpec);
  return found.map((spec) => ({ file: file.replace(/^.*\//, ''), spec }));
});

const root = join(process.cwd());
const docs = readdirSync(join(root, 'docs'))
  .filter((f) => /^lovelace-cards.*\.md$/.test(f))
  .map((f) => readFileSync(join(root, 'docs', f), 'utf8'))
  .join('\n');

test('every spec file exports exactly one card spec named after the file', () => {
  expect(specs.length).toBeGreaterThan(0);
  for (const [file, m] of Object.entries(modules)) expect(Object.values(m).filter(isSpec), file).toHaveLength(1);
  for (const { file, spec } of specs) expect(file, spec.type).toBe(`${spec.type}.spec.ts`);
});

test('every card has an element file that registers it', () => {
  for (const { spec } of specs) {
    const f = join(root, 'src/features/lovelace/presentation', `${spec.type}.element.ts`);
    expect(existsSync(f), spec.type).toBe(true);
    expect(readFileSync(f, 'utf8'), spec.type).toContain('defineCard(');
  }
});

const walk = (fields: readonly FieldSpec[], where: string, out: string[] = []): string[] => {
  for (const f of fields) {
    const w = `${where}.${f.key}`;
    if (!f.label) out.push(`${w}: no label`);
    if ((f.kind === 'select' || f.kind === 'multiselect') && !f.choices?.length) out.push(`${w}: a select with no choices`);
    if (f.kind === 'list' && !f.item?.length) out.push(`${w}: a list with no item fields`);
    if (f.kind === 'list' && f.item) walk(f.item, w, out);
    if (f.kind === 'number' || f.kind === 'slider') {
      if (f.min !== undefined && f.max !== undefined && f.min >= f.max) out.push(`${w}: min >= max`);
    }
    if (f.default !== undefined && (f.kind === 'select') && !f.choices?.some((c) => c.value === f.default)) out.push(`${w}: default is not a choice`);
  }
  return out;
};

test('specs are well formed: unique keys and element ids, valid groups, complete fields', () => {
  for (const { spec } of specs) {
    const keys = spec.fields.map((f) => f.key);
    expect(keys.filter((k, i) => keys.indexOf(k) !== i), `${spec.type} duplicate field keys`).toEqual([]);
    const ids = spec.elements.map((e) => e.id);
    expect(ids.filter((k, i) => ids.indexOf(k) !== i), `${spec.type} duplicate element ids`).toEqual([]);
    expect(ids).toContain('card');
    for (const e of spec.elements) {
      expect(e.label, `${spec.type}.${e.id}`).toBeTruthy();
      for (const g of e.groups) expect(ELEMENT_GROUPS, `${spec.type}.${e.id}`).toContain(g);
    }
    expect(walk(spec.fields, spec.type), spec.type).toEqual([]);
    expect(spec.description.length, spec.type).toBeGreaterThan(20);
    expect(spec.icon, spec.type).toMatch(/^mdi:/);
    expect(spec.grid.columns, spec.type).toBeGreaterThan(0);
  }
});

test('every stub config validates against its own spec and an empty config does not crash the validator', () => {
  const e = (id: string, state = 'on', attributes: Record<string, unknown> = {}) => [id, { entity_id: id, state, attributes }] as const;
  // one live entity of every domain a card may pick for its stub
  const hass = {
    states: Object.fromEntries([
      e('light.a'), e('switch.a'), e('fan.a'), e('input_boolean.a'), e('climate.a', 'heat'), e('humidifier.a'), e('media_player.a', 'playing'), e('weather.a', 'sunny'), e('cover.a', 'open'), e('person.a', 'home'),
      e('scene.a', 'scening'), e('script.a', 'off'), e('binary_sensor.a'), e('lock.a', 'locked'), e('sensor.a', '1', { unit_of_measurement: 'W', device_class: 'power' }),
      e('sensor.b', '2', { unit_of_measurement: 'kWh', device_class: 'energy' }), e('sensor.t', '20', { unit_of_measurement: '°C', device_class: 'temperature' }),
    ]),
  };
  for (const { spec } of specs) {
    expect(validateConfig(spec, stubConfig(spec, hass)), spec.type).toEqual([]);
    expect(() => validateConfig(spec, { type: `custom:${spec.type}` })).not.toThrow();
  }
});

test('the docs describe every card and every one of its options', () => {
  const missing: string[] = [];
  for (const { spec } of specs) {
    if (!docs.includes(`### ${spec.type}`)) missing.push(`${spec.type}: no "### ${spec.type}" section`);
    if (!docs.includes(`type: custom:${spec.type}`)) missing.push(`${spec.type}: no YAML example`);
    const own = spec.fields.filter((f) => !['look', 'theme', 'performance', 'rules', 'visibility', 'tap_action', 'hold_action', 'double_tap_action', 'height', 'templating'].includes(f.key.split('.')[0]) && f.key !== 'name' && f.key !== 'icon');
    for (const f of own) if (!docs.includes(`\`${f.key}\``)) missing.push(`${spec.type}: option \`${f.key}\` is not documented`);
    for (const e of spec.elements) if (!docs.includes(`\`${e.id}\``)) missing.push(`${spec.type}: element \`${e.id}\` is not documented`);
  }
  expect(missing).toEqual([]);
});
