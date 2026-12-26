import { describe, expect, it } from 'vitest';
import {
  isDirectModelUrl,
  linkMeta,
  resolveModelPage,
} from '@/features/models/domain/model-link.utils';
import type { LinkCredit } from '@/features/models/domain/model-source.model';

const UUID = '0123abcd-4567-89ef-0123-456789abcdef';

describe('resolveModelPage', () => {
  it('reads a Poly Haven page', () => {
    expect(resolveModelPage('https://polyhaven.com/a/ArmChair_01')).toEqual({
      source: 'polyhaven',
      uid: 'ArmChair_01',
    });
    expect(resolveModelPage('https://www.polyhaven.com/a/chair-2/?x=1')).toEqual({
      source: 'polyhaven',
      uid: 'chair-2',
    });
  });

  it('reads a Poly Pizza page', () => {
    expect(resolveModelPage('https://poly.pizza/m/5EGNvf5PrN')).toEqual({
      source: 'polypizza',
      uid: '5EGNvf5PrN',
    });
    expect(resolveModelPage('https://poly.pizza/m/abc_-123')).toEqual({
      source: 'polypizza',
      uid: 'abc_-123',
    });
  });

  it('reads a Smithsonian object page and any address that carries a package id', () => {
    const want = { source: 'smithsonian', uid: `3d_package:${UUID}` };
    expect(
      resolveModelPage(`https://3d.si.edu/object/3d/apollo-11-command-module:${UUID}`),
    ).toEqual(want);
    expect(resolveModelPage(`https://3d.si.edu/explorer?id=3d_package:${UUID}`)).toEqual(want);
    expect(resolveModelPage(`https://3d.si.edu/x#3d_package%3A${UUID.toUpperCase()}`)).toEqual(
      want,
    );
  });

  it.each([
    'http://polyhaven.com/a/chair',
    'https://polyhaven.com/a/bad id',
    'https://polyhaven.com/a/',
    'https://polyhaven.com/a/chair/extra',
    'https://polyhaven.com/hdris/chair',
    'https://polyhaven.com/a/' + 'x'.repeat(81),
    'https://poly.pizza/m/short',
    'https://poly.pizza/m/' + 'a'.repeat(17),
    'https://poly.pizza/m/bad!chars1',
    'https://poly.pizza/x/5EGNvf5PrN',
    'https://evilpoly.pizza/m/5EGNvf5PrN',
    'https://poly.pizza.evil.net/m/5EGNvf5PrN',
    'https://user@poly.pizza/m/5EGNvf5PrN',
    'https://poly.pizza:8443/m/5EGNvf5PrN',
    `https://example.com/object/3d/x:${UUID}`,
    'https://3d.si.edu/object/3d/no-uuid',
    'https://3d.si.edu/object/3d/x:not-a-uuid',
    'https://example.com/a.glb',
    'not a url',
    '',
  ])('does not read %j as a library page', (url) => expect(resolveModelPage(url)).toBeNull());
});

describe('isDirectModelUrl', () => {
  it.each([
    'https://example.com/a.glb',
    'https://example.com/a/b.GLTF',
    'https://example.com/a.zip?download=1',
    'https://example.com/a.Glb#x',
  ])('accepts %s', (u) => expect(isDirectModelUrl(u)).toBe(true));

  it.each([
    'http://example.com/a.glb',
    'https://example.com/a.fbx',
    'https://example.com/a.glb.html',
    'https://example.com/glb',
    'https://example.com/?file=a.glb',
    'ftp://example.com/a.glb',
    'nonsense.glb',
  ])('refuses %s', (u) => expect(isDirectModelUrl(u)).toBe(false));
});

describe('linkMeta', () => {
  const URL_ = 'https://files.example.com/chair.glb';
  const credit = (over: Partial<LinkCredit> = {}): LinkCredit => ({
    name: 'Chair',
    author: 'Jane',
    authorUrl: 'https://jane.example.com',
    license: 'by',
    licenseLabel: '',
    confirmed: true,
    ...over,
  });
  const err = (over: Partial<LinkCredit>, url = URL_) => {
    const r = linkMeta(url, credit(over));
    if (!('error' in r)) throw new Error('expected an error');
    return r.error;
  };

  it('builds the import facts', () => {
    expect(linkMeta(URL_, credit())).toEqual({
      source: 'url',
      uid: URL_,
      name: 'Chair',
      author: 'Jane',
      authorUrl: 'https://jane.example.com/',
      license: 'by',
      licenseLabel: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
      sourceUrl: URL_,
      via: 'files.example.com',
    });
  });

  it('takes the owner words for another licence, with no licence link', () => {
    const r = linkMeta(URL_, credit({ license: 'other', licenseLabel: ' my own work ' }));
    expect(r).toMatchObject({ license: 'other', licenseLabel: 'my own work', licenseUrl: '' });
  });

  it('accepts an empty author link and every standard licence', () => {
    expect(linkMeta(URL_, credit({ authorUrl: '' }))).toMatchObject({ authorUrl: '' });
    for (const license of ['cc0', 'by', 'by-sa', 'pd'] as const) {
      expect(linkMeta(URL_, credit({ license }))).toMatchObject({ license });
    }
  });

  it('refuses an unticked box first', () => {
    expect(err({ confirmed: false, name: '' })).toBe('Tick the box to say you may use this file.');
    expect(err({ confirmed: undefined as unknown as boolean })).toContain('Tick the box');
  });

  it('refuses a missing name or author, and cleans and cuts long text', () => {
    expect(err({ name: '  <>  ' })).toBe('Give the model a name.');
    expect(err({ author: '' })).toBe('Say who made it.');
    const r = linkMeta(URL_, credit({ name: `<b>${'n'.repeat(200)}`, author: 'a'.repeat(100) }));
    if ('error' in r) throw new Error(r.error);
    expect(r.name).toHaveLength(80);
    expect(r.name).not.toContain('<');
    expect(r.author).toHaveLength(80);
  });

  it('refuses an unknown licence and a too short own licence', () => {
    expect(err({ license: 'gpl' as unknown as LinkCredit['license'] })).toContain('licence');
    expect(err({ license: 'other', licenseLabel: 'ab' })).toContain('licence');
    expect(err({ license: 'other', licenseLabel: '' })).toContain('licence');
  });

  it('refuses an author link that is not https', () => {
    expect(err({ authorUrl: 'http://jane.example.com' })).toContain('https://');
    expect(err({ authorUrl: 'javascript:alert(1)' })).toContain('https://');
    expect(err({ authorUrl: 'jane' })).toContain('https://');
  });

  it('refuses a model link that is not https', () => {
    expect(err({}, 'http://files.example.com/a.glb')).toContain('https');
    expect(err({}, 'nope')).toContain('https');
  });
});
