import { describe, expect, it } from 'vitest';
import { screenSummary, type SummaryFacts } from '@/app/_shell/settings-summary.utils';

const facts: SummaryFacts = {
  tier: 'Eco',
  manualTier: false,
  kiosk: true,
  keepOn: true,
  saverMinutes: 15,
  wall: false,
};
const row = (f: SummaryFacts, id: string) => screenSummary(f).find((r) => r.id === id)!;

describe('screenSummary', () => {
  it('lists the four settings that matter on a wall screen, in plain words', () => {
    const rows = screenSummary(facts);
    expect(rows.map((r) => r.id)).toEqual(['quality', 'kiosk', 'wake', 'saver']);
    expect(row(facts, 'quality').value).toBe('Eco (automatic)');
    expect(row(facts, 'kiosk').value).toBe('On');
    expect(row(facts, 'saver').value).toBe('After 15 min');
  });

  it('says a tier the person picked is not automatic', () => {
    expect(row({ ...facts, manualTier: true }, 'quality').value).toBe('Eco');
  });

  it('shows the wall display instead of the screensaver when it is on', () => {
    const r = row({ ...facts, wall: true }, 'saver');
    expect(r.label).toBe('Wall display');
    expect(r.value).toBe('On');
  });

  it('reads Off for a screensaver of 0 minutes and a kiosk that is not on', () => {
    expect(row({ ...facts, saverMinutes: 0 }, 'saver').value).toBe('Off');
    expect(row({ ...facts, kiosk: false }, 'kiosk').value).toBe('Off');
  });

  it('keeps no dash in any sentence', () => {
    for (const r of screenSummary(facts))
      expect(`${r.label} ${r.value} ${r.note}`).not.toMatch(/[\u2013\u2014]/);
  });
});
