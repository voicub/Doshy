import { describe, expect, it } from 'vitest';
import {
  emptyFileCredit,
  fileCreditParams,
  fileMeta,
  fileProblem,
  isOwnFile,
  nameFromFile,
  parseFileCredit,
} from '@/features/models/domain/model-file-credit.utils';
import type { FileCredit } from '@/features/models/domain/model-source.model';

const UID = 'abcdef0123456789';
const own = (over: Partial<FileCredit> = {}): FileCredit => ({
  ...emptyFileCredit('Oak table'),
  confirmed: true,
  ...over,
});

describe('emptyFileCredit', () => {
  it('starts as an unconfirmed own file named after the file', () => {
    expect(emptyFileCredit('Chair')).toEqual({
      name: 'Chair',
      author: '',
      authorUrl: '',
      sourceUrl: '',
      license: 'other',
      licenseLabel: 'My own file',
      confirmed: false,
    });
  });

  it('has an empty name by default', () => {
    expect(emptyFileCredit().name).toBe('');
  });
});

describe('nameFromFile', () => {
  it('drops the extension and turns dashes and underscores into spaces', () => {
    expect(nameFromFile('oak-table_v2.glb')).toBe('oak table v2');
    expect(nameFromFile('Sofa.GLTF')).toBe('Sofa');
    expect(nameFromFile('pack.zip')).toBe('pack');
  });

  it('keeps a spaced dash, so a shop name reads as it was written', () => {
    expect(nameFromFile('ALEX comodă 9 sertare - alb (90486139).glb')).toBe(
      'ALEX comodă 9 sertare - alb (90486139)',
    );
  });

  it('drops the article number in brackets only when the name would otherwise be cut inside it (over 40 characters)', () => {
    expect(nameFromFile('EKET Corp cu 2 uși şi 1 poliță - alb (20333951).glb')).toBe(
      'EKET Corp cu 2 uși şi 1 poliță - alb',
    );
    expect(nameFromFile('EKET corp - alb (80334603).glb')).toBe('EKET corp - alb (80334603)');
  });

  it('keeps Romanian letters and brackets in a name', () => {
    expect(nameFromFile('HEKTAR Lampadar 3 spoturi - gri închis (20393600).glb')).toContain(
      'închis',
    );
  });

  it('keeps the name within 80 characters', () => {
    expect(nameFromFile(`${'a'.repeat(120)}.glb`)).toHaveLength(80);
  });
});

describe('isOwnFile', () => {
  it('is true only for the other licence with the own file label', () => {
    expect(isOwnFile({ license: 'other', licenseLabel: 'My own file' })).toBe(true);
    expect(isOwnFile({ license: 'other', licenseLabel: 'Bought on a site' })).toBe(false);
    expect(isOwnFile({ license: 'by', licenseLabel: 'My own file' })).toBe(false);
  });
});

describe('fileMeta', () => {
  it('needs only the name and the tick for an own file', () => {
    expect(fileMeta(own(), UID)).toEqual({
      source: 'file',
      uid: UID,
      name: 'Oak table',
      author: '',
      authorUrl: '',
      license: 'other',
      licenseLabel: 'My own file',
      licenseUrl: '',
      sourceUrl: '',
      via: '',
    });
  });

  it('keeps a given author and https links', () => {
    const meta = fileMeta(
      own({ author: 'Ana', authorUrl: 'https://ana.test/me', sourceUrl: 'https://shop.test/x' }),
      UID,
    );

    expect(meta).toMatchObject({
      author: 'Ana',
      authorUrl: 'https://ana.test/me',
      sourceUrl: 'https://shop.test/x',
    });
  });

  it('uses the standard label and link of a Creative Commons licence', () => {
    const meta = fileMeta(own({ license: 'by', author: 'Ana', licenseLabel: 'ignored' }), UID);

    expect(meta).toMatchObject({
      license: 'by',
      licenseLabel: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    });
  });

  it('refuses a file that is not confirmed', () => {
    expect(fileMeta(own({ confirmed: false }), UID)).toEqual({
      error: 'Tick the box to say you may use this file.',
    });
  });

  it('refuses an empty or blank name', () => {
    expect(fileMeta(own({ name: '   ' }), UID)).toEqual({ error: 'Give the model a name.' });
  });

  it('refuses a licence that is not known', () => {
    const credit = { ...own(), license: 'by-nc' } as unknown as FileCredit;

    expect(fileMeta(credit, UID)).toEqual({ error: 'Pick the licence the file comes with.' });
  });

  it.each(['by', 'by-sa'] as const)('asks for the maker of a %s file', (license) => {
    expect(fileMeta(own({ license }), UID)).toEqual({
      error: expect.stringContaining('say who made it'),
    });
  });

  it('asks for a licence text of 3 letters or more for another licence', () => {
    expect(fileMeta(own({ licenseLabel: 'ok' }), UID)).toEqual({
      error: expect.stringContaining('3 letters or more'),
    });
  });

  it('refuses an author link that is not https', () => {
    expect(fileMeta(own({ authorUrl: 'http://a.test' }), UID)).toEqual({
      error: 'The author link must start with https://.',
    });
  });

  it('refuses a source link that is not https', () => {
    expect(fileMeta(own({ sourceUrl: 'javascript:alert(1)' }), UID)).toEqual({
      error: expect.stringContaining('must start with https://'),
    });
  });
});

describe('fileProblem', () => {
  it('is null for a credit that can be imported', () => {
    expect(fileProblem(own())).toBeNull();
  });

  it('is the sentence of what is missing', () => {
    expect(fileProblem(own({ confirmed: false }))).toBe(
      'Tick the box to say you may use this file.',
    );
  });
});

describe('fileCreditParams and parseFileCredit', () => {
  it('round trip a credit through the query string', () => {
    const credit = own({
      author: 'Ana & Co',
      authorUrl: 'https://ana.test/?a=1',
      sourceUrl: 'https://shop.test/x',
    });

    const q = new URLSearchParams(fileCreditParams(credit).toString());

    expect(parseFileCredit(q)).toEqual(credit);
  });

  it('writes the tick as 1 or 0', () => {
    expect(fileCreditParams(own()).get('confirmed')).toBe('1');
    expect(fileCreditParams(own({ confirmed: false })).get('confirmed')).toBe('0');
  });

  it('reads anything but 1 as not confirmed', () => {
    const q = fileCreditParams(own());
    q.set('confirmed', 'true');

    expect(parseFileCredit(q)).toMatchObject({ confirmed: false });
  });

  it('refuses a text that is too long', () => {
    const q = fileCreditParams(own({ name: 'a'.repeat(321) }));

    expect(parseFileCredit(q)).toBe(
      'The name, author, links and licence text must be short plain text.',
    );
  });

  it('refuses a link that is too long', () => {
    const q = fileCreditParams(own({ sourceUrl: `https://a.test/${'a'.repeat(500)}` }));

    expect(typeof parseFileCredit(q)).toBe('string');
  });

  it('refuses a licence that is unknown or missing', () => {
    const q = fileCreditParams(own());
    q.set('license', 'by-nc');
    expect(parseFileCredit(q)).toBe('That licence is not one this app can use.');
    q.delete('license');
    expect(parseFileCredit(q)).toBe('That licence is not one this app can use.');
  });
});
