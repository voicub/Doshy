import { describe, expect, it } from 'vitest';
import { parseNewLink } from '@/features/guests/domain/guest-link-input.utils';

const base = { dashboardId: 1, label: '', pin: null, expires: '7d', live: false, location: false };
const refused = (status: number) => expect.objectContaining({ status });

describe('parseNewLink', () => {
  it('takes markup and line breaks out of the name the owner types', () => {
    const named = parseNewLink({
      ...base,
      label: '  <b>Hi</b>\n there  ',
      extra: { __proto__: 1 },
    });
    expect(named.label).not.toMatch(/[<>\n]/);
    expect({ ...named, label: '' }).toEqual(base);
  });

  it('keeps a PIN of 4 to 8 digits and reads an empty one as none', () => {
    expect(parseNewLink({ ...base, pin: '' }).pin).toBeNull();
    expect(parseNewLink({ ...base, pin: '12345678' }).pin).toBe('12345678');
  });

  it('offers an hour, a day, a week or never, and nothing else', () => {
    for (const ok of ['1h', '1d', '7d', 'never'])
      expect(parseNewLink({ ...base, expires: ok }).expires).toBe(ok);
    for (const bad of ['2d', 'forever', '', 7, null, undefined])
      expect(() => parseNewLink({ ...base, expires: bad })).toThrow(refused(400));
  });

  it('refuses a body whose plan, PIN, name or flags are not what they must be', () => {
    const bad = [
      null,
      [],
      'x',
      5,
      {},
      { ...base, dashboardId: '1' },
      { ...base, dashboardId: 0 },
      { ...base, dashboardId: 1.5 },
      { ...base, pin: '123' },
      { ...base, pin: '123456789' },
      { ...base, pin: '12ab' },
      { ...base, pin: 1234 },
      { ...base, label: 5 },
      { ...base, live: 'yes' },
      { ...base, location: 1 },
    ];
    for (const body of bad)
      expect(() => parseNewLink(body), JSON.stringify(body)).toThrow(refused(400));
  });
});
