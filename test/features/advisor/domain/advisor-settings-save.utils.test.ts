import { describe, expect, it } from 'vitest';
import { parseSettingsSave } from '@/features/advisor/domain/advisor-settings-save.utils';
import { DEFAULT_SETTINGS } from '@/features/advisor/domain/advisor-settings.utils';

const MESSAGE = 'Send settings and an optional ENTSO-E token.';

describe('parseSettingsSave', () => {
  it('accepts settings alone and fills every field', () => {
    expect(parseSettingsSave({ settings: {} })).toEqual({
      settings: DEFAULT_SETTINGS,
      token: null,
      clearToken: false,
    });
  });

  it('accepts a token or a clear request', () => {
    expect(parseSettingsSave({ settings: {}, token: 'abcdefgh-1234' })).toMatchObject({
      token: 'abcdefgh-1234',
      clearToken: false,
    });
    expect(parseSettingsSave({ settings: {}, clearToken: true })).toMatchObject({
      token: null,
      clearToken: true,
    });
    expect(parseSettingsSave({ settings: {}, clearToken: false })).toMatchObject({
      clearToken: false,
    });
  });

  it('checks the settings field by field and never keeps a stray token field', () => {
    const { settings } = parseSettingsSave({
      settings: { climate: { min: -999, max: 999 }, token: 'never-store' },
    });
    expect(JSON.stringify(settings)).not.toContain('never-store');
    expect(settings.climate.min).toBeGreaterThan(-999);
  });

  it.each([
    ['not an object', 'text'],
    ['null', null],
    ['an array', []],
    ['no settings', { token: 'abcdefgh' }],
    ['settings that is not an object', { settings: 'x' }],
    ['an unknown key', { settings: {}, extra: 1 }],
    ['a clearToken that is not a boolean', { settings: {}, clearToken: 'yes' }],
    ['a token that is not text', { settings: {}, token: 12345678 }],
    ['a token that is too short', { settings: {}, token: 'abc' }],
    ['a token with a line break', { settings: {}, token: 'bad\nsecret' }],
    ['a token that is too long', { settings: {}, token: 'a'.repeat(129) }],
    ['a token together with clearToken', { settings: {}, token: 'abcdefgh', clearToken: true }],
  ])('refuses %s with the 400 text', (_name, body) => {
    expect(() => parseSettingsSave(body)).toThrow(
      expect.objectContaining({ status: 400, code: 'bad_request', message: MESSAGE }),
    );
  });
});
