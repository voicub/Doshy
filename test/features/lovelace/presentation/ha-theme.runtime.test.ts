import { afterEach, expect, test, vi } from 'vitest';
import { haThemeReader } from '@/features/lovelace/presentation/ha-theme.runtime';

// A browser in miniature: the host has theme variables, the probe accepts a colour or refuses it (a gradient is not a colour) and reports it as `rgb()`.
const NAMED: Record<string, string> = {
  red: 'rgb(255, 0, 0)',
  '#123456': 'rgb(18, 52, 86)',
  'rgb(1, 2, 3)': 'rgb(1, 2, 3)',
};
function browser(vars: Record<string, string>) {
  const host = { vars } as unknown as HTMLElement & { vars: Record<string, string> };
  let reads = 0;
  const probe = {
    style: {
      held: '',
      set color(v: string) {
        this.held = v in NAMED ? v : '';
      },
      get color() {
        return this.held;
      },
    },
  } as unknown as HTMLElement;
  vi.stubGlobal('getComputedStyle', (el: unknown) =>
    el === host
      ? { getPropertyValue: (n: string) => ((reads += 1), host.vars[n] ?? '') }
      : { color: NAMED[(probe.style as unknown as { held: string }).held] ?? '' },
  );
  return { host, probe, reads: () => reads };
}
afterEach(() => vi.unstubAllGlobals());

test('a theme variable becomes the colour the browser computes for it; a missing one is the default theme', () => {
  const b = browser({ '--primary-color': 'red', '--card-background-color': '#123456' });
  const read = haThemeReader(b.host, b.probe);
  const colors = read(true);
  expect(colors.primary.rgb).toEqual([255, 0, 0]);
  expect(colors.card.rgb).toEqual([18, 52, 86]);
  expect(colors.text.rgb).toEqual([225, 225, 225]); // --primary-text-color is not set: Home Assistant's dark default
  expect(read(false).text.rgb).toEqual([33, 33, 33]);
});

test('a first variable that is not a colour (a gradient card background) hands over to the next one', () => {
  const b = browser({
    '--ha-card-background': 'linear-gradient(red, blue)',
    '--card-background-color': 'rgb(1, 2, 3)',
  });
  expect(haThemeReader(b.host, b.probe)(true).card.rgb).toEqual([1, 2, 3]);
});

test('the answer is kept until a variable changes, then asked again', () => {
  const b = browser({ '--primary-color': 'red' });
  const read = haThemeReader(b.host, b.probe);
  const first = read(true);
  expect(read(true)).toBe(first);
  b.host.vars['--primary-color'] = '#123456';
  expect(read(true)).not.toBe(first);
  expect(read(true).primary.rgb).toEqual([18, 52, 86]);
});
