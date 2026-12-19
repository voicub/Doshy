import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Eyebrow from '@/core/components/ui/eyebrow';
import Numeral from '@/core/components/ui/numeral';
import Plate from '@/core/components/ui/plate';
import Rule from '@/core/components/ui/rule';

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe('Plate', () => {
  it('is a plain plate by default and adds only the classes asked for', () => {
    expect(html(createElement(Plate, null, 'x'))).toBe('<div class="plate">x</div>');
    const full = html(
      createElement(Plate, { ticks: true, raised: true, float: true, as: 'section' }),
    );
    expect(full).toContain('<section');
    for (const c of ['plate', 'is-raised', 'is-float', 'has-ticks']) expect(full).toContain(c);
  });
  it('passes ARIA and data attributes through', () => {
    expect(html(createElement(Plate, { 'aria-label': 'Climate', role: 'region' }))).toContain(
      'aria-label="Climate"',
    );
  });
});

describe('Rule', () => {
  it('is hidden from assistive technology and draws an ornament only for diamond and dot', () => {
    expect(html(createElement(Rule))).toContain('aria-hidden="true"');
    expect(html(createElement(Rule))).toContain('rule-orn');
    expect(html(createElement(Rule, { variant: 'dot' }))).toContain('is-dot');
    expect(html(createElement(Rule, { variant: 'double' }))).not.toContain('rule-orn');
    expect(html(createElement(Rule, { variant: 'plain', align: 'left' }))).toContain('is-left');
  });
});

describe('Eyebrow and Numeral', () => {
  it('an eyebrow keeps its id for aria-labelledby and marks the accent one', () => {
    const out = html(createElement(Eyebrow, { id: 'h', accent: true, children: 'Climate' }));
    expect(out).toContain('id="h"');
    expect(out).toContain('is-accent');
    expect(out).toContain('>Climate<');
  });
  it('a numeral writes the value and the unit as text, with a size step only when not the default', () => {
    const out = html(createElement(Numeral, { value: '21.5', unit: 'C', size: 'lg' }));
    expect(out).toContain('numeral is-lg');
    expect(out).toContain('>21.5<');
    expect(out).toContain('>C<');
    expect(html(createElement(Numeral, { value: 3 }))).not.toContain('is-');
  });
});
