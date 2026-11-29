import { describe, expect, it } from 'vitest';
import { hexToRgb, isOn, lightInfo, rgbCss } from '@/features/devices/domain/light.utils';
import { makeHaState } from '@test/features/devices/domain/ha-state.fixture';

describe('light utils', () => {
  it('reads on and playing as on, anything else as off', () => {
    expect(isOn(makeHaState('light.a', 'on'))).toBe(true);
    expect(isOn(makeHaState('media_player.a', 'playing'))).toBe(true);
    expect(isOn(makeHaState('light.a', 'off'))).toBe(false);
    expect(isOn(undefined)).toBe(false);
  });

  it('turns a hex colour into rgb and rgb into a css colour', () => {
    expect(hexToRgb('#ff8000')).toEqual([255, 128, 0]);
    expect(rgbCss([1, 2, 3], 0.5)).toBe('rgba(1,2,3,0.5)');
    expect(rgbCss([1, 2, 3])).toBe('rgba(1,2,3,1)');
  });

  it('prefers the colour Home Assistant reports, then the temperature, then the fallback', () => {
    expect(
      lightInfo(makeHaState('light.a', 'on', { rgb_color: [9, 8, 7] }), '#000000').rgb,
    ).toEqual([9, 8, 7]);
    expect(
      lightInfo(makeHaState('light.a', 'on', { color_temp_kelvin: 2700 }), '#000000').rgb,
    ).toEqual([255, 167, 87]);
    expect(lightInfo(makeHaState('light.a', 'on'), '#102030').rgb).toEqual([16, 32, 48]);
  });

  it('scales the level by brightness, never below 0.15 while on, and 0 when off', () => {
    expect(lightInfo(makeHaState('light.a', 'on', { brightness: 255 }), '#fff').level).toBe(1);
    expect(lightInfo(makeHaState('light.a', 'on', { brightness: 1 }), '#fff').level).toBe(0.15);
    expect(lightInfo(makeHaState('light.a', 'on'), '#fff').level).toBe(1);
    expect(lightInfo(makeHaState('light.a', 'off', { brightness: 255 }), '#fff')).toMatchObject({
      on: false,
      level: 0,
    });
    expect(lightInfo(undefined, '#fff').on).toBe(false);
  });
});
