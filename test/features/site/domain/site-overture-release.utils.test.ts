import { describe, expect, it } from 'vitest';
import { OvertureError } from '@/features/site/domain/site-overture.errors';
import {
  RELEASE_RE,
  checkedArchiveUrl,
  latestReleaseName,
  releaseFromTheme,
  savedReleaseOf,
  themeCatalogUrl,
} from '@/features/site/domain/site-overture-release.utils';
import { ARCHIVE_URL, RELEASE } from '@test/features/site/domain/site-overture-upstream.fixture';

describe('checkedArchiveUrl', () => {
  it('accepts the release archive on both of Overture hosts', () => {
    expect(checkedArchiveUrl(ARCHIVE_URL, RELEASE)).toBe(ARCHIVE_URL);
    expect(
      checkedArchiveUrl(
        `https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/${RELEASE}/buildings.pmtiles`,
        RELEASE,
      ),
    ).toBeTruthy();
  });

  it.each([
    ['another host', `https://evil.example/${RELEASE}/buildings.pmtiles`],
    ['plain http', `http://tiles.overturemaps.org/${RELEASE}/buildings.pmtiles`],
    ['a port', `https://tiles.overturemaps.org:8443/${RELEASE}/buildings.pmtiles`],
    ['credentials', `https://user:pw@tiles.overturemaps.org/${RELEASE}/buildings.pmtiles`],
    ['another theme', `https://tiles.overturemaps.org/${RELEASE}/places.pmtiles`],
    ['another release', 'https://tiles.overturemaps.org/2026-10-21.0/buildings.pmtiles'],
    ['a query', `https://tiles.overturemaps.org/${RELEASE}/buildings.pmtiles?x=1`],
    [
      'a look-alike host',
      `https://tiles.overturemaps.org.evil.example/${RELEASE}/buildings.pmtiles`,
    ],
    ['the file scheme', 'file:///etc/passwd'],
    ['a number', 42],
    ['nothing', undefined],
  ])('refuses %s', (_name, href) => {
    expect(checkedArchiveUrl(href, RELEASE)).toBeUndefined();
  });

  it('only lets release names of the form year-month-day.n into a URL', () => {
    expect(RELEASE_RE.test(RELEASE)).toBe(true);
    for (const bad of ['../2026', '2026-11-18.0/x', 'latest'])
      expect(RELEASE_RE.test(bad)).toBe(false);
  });
});

describe('latestReleaseName', () => {
  it('reads the release the STAC root names', () => {
    expect(latestReleaseName({ latest: RELEASE })).toBe(RELEASE);
  });

  it.each([[{ latest: '../../etc' }], [{}], [null], ['latest']])(
    'refuses %j with a 502 sentence',
    (root) => {
      expect(() => latestReleaseName(root)).toThrow(OvertureError);
      expect(() => latestReleaseName(root)).toThrow(/did not name a current release/);
    },
  );
});

describe('releaseFromTheme', () => {
  it('takes the first checked pmtiles link', () => {
    const theme = {
      links: [
        { rel: 'root', href: 'https://stac.overturemaps.org/catalog.json' },
        { rel: 'pmtiles', href: 'https://evil.example/x.pmtiles' },
        { rel: 'pmtiles', href: ARCHIVE_URL },
      ],
    };
    expect(releaseFromTheme(theme, RELEASE)).toEqual({ release: RELEASE, url: ARCHIVE_URL });
  });

  it.each([
    [{ links: [{ rel: 'pmtiles', href: 'https://evil.example/x.pmtiles' }] }],
    [{}],
    [{ links: 'none' }],
    [null],
  ])('is a 502 "did not link" when no link is a checked archive: %j', (theme) => {
    const run = () => releaseFromTheme(theme, RELEASE);
    expect(run).toThrow(OvertureError);
    expect(run).toThrow(/link/);
  });

  it('names the theme catalogue of the release', () => {
    expect(themeCatalogUrl(RELEASE)).toBe(
      `https://stac.overturemaps.org/${RELEASE}/buildings/catalog.json`,
    );
  });
});

describe('savedReleaseOf', () => {
  const saved = { at: 5, release: RELEASE, url: ARCHIVE_URL };

  it('restores what was written', () => {
    expect(savedReleaseOf(saved)).toEqual({
      at: 5,
      release: { release: RELEASE, url: ARCHIVE_URL },
    });
  });

  it.each([
    ['no time', { ...saved, at: '5' }],
    ['an odd release name', { ...saved, release: '../x' }],
    ['an unchecked url', { ...saved, url: 'https://evil.example/x.pmtiles' }],
    ['a url of another release', { ...saved, release: '2026-10-21.0' }],
    ['an array', []],
    ['nothing', undefined],
  ])('refuses %s', (_name, raw) => {
    expect(savedReleaseOf(raw)).toBeUndefined();
  });
});
