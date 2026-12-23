import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { KIND_IDS, KIND_ORDER } from '@/features/racks/domain/rack-import-kinds.constants';
import {
  nasSize,
  pduSize,
  serverSize,
  switchSize,
  upsSize,
} from '@/features/racks/domain/rack-import-size.utils';
import { IMPORT_RULES_TEXT, KIND_RULES } from '@/features/racks/domain/rack-import-table.constants';

describe('rack import table', () => {
  it('names only rg_ ids', () => {
    for (const id of KIND_IDS) expect(id).toMatch(/^rg_[a-z0-9_]+$/);
  });

  it('uses only kinds that exist in the catalog with gear, and fits their size', () => {
    for (const id of KIND_IDS) {
      const def = CATALOG[id];
      expect(def, id).toBeDefined();
      expect(def.gear, id).toBeDefined();
    }
    for (const rule of KIND_RULES) {
      const gear = CATALOG[rule.kind]?.gear;
      expect(KIND_IDS, rule.id).toContain(rule.kind);
      expect(gear?.u, rule.id).toBe(rule.u);
      expect(gear?.width, rule.id).toBe(rule.width);
    }
  });

  it('only ever sizes to a kind it lists', () => {
    const texts = [
      '',
      'usw 24 poe',
      'usw 48',
      'us 8',
      'usw lite 16 poe',
      'switch ports 26',
      'switch ports 12',
      '8 bays',
      '12 bay',
      '24 bay nas',
      'nas 4u',
      'server 1u',
      'server 4u',
      'ups 3000',
      'vertical pdu',
      'pdu',
    ];
    for (const text of texts)
      for (const size of [switchSize, nasSize, serverSize, upsSize, pduSize]) {
        const { kind } = size(text);
        expect(KIND_IDS, `${size.name}(${text})`).toContain(kind);
        const def = CATALOG[kind as string];
        expect(def?.gear, `${size.name}(${text})`).toBeDefined();
      }
  });

  it('sizes by what the name says', () => {
    expect(switchSize('usw pro 48 poe').kind).toBe('rg_switch_48_poe');
    expect(switchSize('us 16').kind).toBe('rg_switch_16');
    expect(switchSize('network switch ports 26').kind).toBe('rg_switch_24');
    expect(nasSize('synology 12 bay').kind).toBe('rg_nas_2u_12bay');
    expect(nasSize('qnap 4u').kind).toBe('rg_nas_4u_24bay');
    expect(serverSize('dell 1u').kind).toBe('rg_server_1u');
    expect(upsSize('apc 3000').kind).toBe('rg_ups_3u');
    expect(pduSize('vertical pdu')).toMatchObject({ kind: 'rg_pdu_0u_12', u: 0, face: 'rear' });
  });

  it('lists every row as a plain sentence and ranks every kind', () => {
    expect(IMPORT_RULES_TEXT).toHaveLength(KIND_RULES.length);
    for (const line of IMPORT_RULES_TEXT) expect(line).not.toMatch(/[\u2013\u2014]/);
    expect([...KIND_ORDER].sort()).toEqual(
      [...KIND_IDS].filter((id) => KIND_ORDER.includes(id)).sort(),
    );
    for (const id of KIND_IDS) expect(KIND_ORDER, id).toContain(id);
  });

  it('has unique row ids', () => {
    expect(new Set(KIND_RULES.map((r) => r.id)).size).toBe(KIND_RULES.length);
  });
});
