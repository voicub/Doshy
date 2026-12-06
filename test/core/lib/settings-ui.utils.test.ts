import { describe, expect, it, vi } from 'vitest';
import {
  OPEN_SETTINGS_EVENT,
  SECTION_HINT,
  SECTION_LABEL,
  SETTINGS_SECTIONS,
  isSettingsSection,
  openSettings,
  sectionOfEvent,
} from '@/core/lib/settings-ui.utils';

describe('settings sections', () => {
  it('has a plain name and one line of help for every section, without dashes', () => {
    for (const id of SETTINGS_SECTIONS) {
      expect(SECTION_LABEL[id].length).toBeGreaterThan(0);
      expect(SECTION_HINT[id].length).toBeGreaterThan(0);
      expect(`${SECTION_LABEL[id]} ${SECTION_HINT[id]}`).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it('knows its own ids', () => {
    expect(isSettingsSection('graphics')).toBe(true);
    expect(isSettingsSection('display')).toBe(false);
    expect(isSettingsSection(undefined)).toBe(false);
  });
});

describe('openSettings', () => {
  it('asks the mounted host to open, on the section given', () => {
    const seen: Event[] = [];
    vi.stubGlobal('window', { dispatchEvent: (e: Event) => seen.push(e) });
    openSettings('data');
    openSettings();
    expect(seen.map((e) => e.type)).toEqual([OPEN_SETTINGS_EVENT, OPEN_SETTINGS_EVENT]);
    expect(sectionOfEvent(seen[0])).toBe('data');
    expect(sectionOfEvent(seen[1])).toBeNull();
    vi.unstubAllGlobals();
  });

  it('ignores a section it does not know', () => {
    expect(sectionOfEvent(new CustomEvent('x', { detail: { section: 'nope' } }))).toBeNull();
    expect(sectionOfEvent(new Event('x'))).toBeNull();
  });
});
