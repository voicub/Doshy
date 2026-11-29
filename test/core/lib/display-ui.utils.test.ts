import { describe, expect, it, vi } from 'vitest';
import { OPEN_DISPLAY_EVENT } from '@/core/lib/display.utils';
import { openDisplaySettings } from '@/core/lib/display-ui.utils';

describe('openDisplaySettings', () => {
  it('asks the mounted Display host to open through the window event', () => {
    const dispatched: Event[] = [];
    vi.stubGlobal('window', { dispatchEvent: (e: Event) => dispatched.push(e) });
    openDisplaySettings();
    expect(dispatched.map((e) => e.type)).toEqual([OPEN_DISPLAY_EVENT]);
  });
});
