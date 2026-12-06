import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Tabs, { tabId, tabPanelId } from '@/core/components/ui/tabs';

const TABS = [
  { id: 'overlay', label: 'Overlay' },
  { id: 'time', label: 'Time' },
  { id: 'events', label: 'Events' },
] as const;
const html = (value: (typeof TABS)[number]['id']) =>
  renderToStaticMarkup(
    createElement(Tabs, {
      tabs: TABS,
      value,
      onChange: () => {},
      label: 'Layers sections',
      base: 'lay',
    }),
  );

describe('Tabs', () => {
  it('is a named tab list of three tabs, one selected', () => {
    const out = html('time');
    expect(out).toContain('role="tablist"');
    expect(out).toContain('aria-label="Layers sections"');
    expect(out.match(/role="tab"/g)).toHaveLength(3);
    expect(out.match(/aria-selected="true"/g)).toHaveLength(1);
  });

  it('makes the selected tab the only tab stop and points each tab at its panel', () => {
    const out = html('events');
    expect(out.match(/tabindex="0"/g)).toHaveLength(1);
    expect(out.match(/tabindex="-1"/g)).toHaveLength(2);
    for (const t of TABS) {
      expect(out).toContain(`id="${tabId('lay', t.id)}"`);
      expect(out).toContain(`aria-controls="${tabPanelId('lay', t.id)}"`);
    }
  });
});
