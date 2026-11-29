import { beforeEach, describe, expect, it } from 'vitest';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import { GuestLinksUseCase } from '@/features/guests/data/guest-links.usecase';
import { GuestSecretsService } from '@/features/guests/data/guest-secrets.service';
import { FakeGuestLinksRepository } from '@test/features/guests/domain/guest-links.repository.fake';

const scope = SHARED_SCOPE;
const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;
const refused = (status: number, code?: string) => expect.objectContaining({ status, ...(code ? { code } : {}) });
const body = { dashboardId: 1, label: 'Mum', expires: '1d', live: false, location: false };

describe('GuestLinksUseCase', () => {
  let repo: FakeGuestLinksRepository;
  let secrets: GuestSecretsService;
  let links: GuestLinksUseCase;

  beforeEach(() => {
    repo = new FakeGuestLinksRepository([1]);
    secrets = new GuestSecretsService();
    links = new GuestLinksUseCase(repo, secrets);
  });

  describe('create', () => {
    it('answers with the token once and stores only its hash', async () => {
      const { link, token } = await links.create(scope, body, NOW);

      expect(link).toMatchObject({ label: 'Mum', pin: false, expired: false });
      expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/);
      expect(JSON.stringify(repo.stored)).not.toContain(token);
      expect(repo.stored[0].tokenHash).toBe(secrets.hashToken(token));
      expect(JSON.stringify(links.list(scope, '1', NOW))).not.toContain(token);
    });

    it('stores a PIN only as a salted hash', async () => {
      const { link } = await links.create(scope, { ...body, pin: '482913' }, NOW);

      expect(link.pin).toBe(true);
      const [stored] = repo.stored;
      expect(JSON.stringify(stored)).not.toContain('482913');
      expect(await secrets.verifyPin('482913', stored.pinHash ?? '', stored.pinSalt ?? '')).toBe(true);
    });

    it('ends a link after the time the owner chose', async () => {
      const expiry = async (expires: string) => (await links.create(scope, { ...body, expires }, NOW)).link.expiresAt;

      expect(await expiry('1h')).toBe(NOW + HOUR);
      expect(await expiry('1d')).toBe(NOW + 24 * HOUR);
      expect(await expiry('7d')).toBe(NOW + 7 * 24 * HOUR);
      expect(await expiry('never')).toBeNull();
    });

    it('refuses a bad body before the repository is asked', async () => {
      await expect(links.create(scope, { ...body, expires: 'forever' }, NOW)).rejects.toMatchObject({ status: 400 });
      expect(repo.callsTo('create')).toHaveLength(0);
    });

    it('passes on the 404 of a plan that is not there', async () => {
      await expect(links.create(scope, { ...body, dashboardId: 99 }, NOW)).rejects.toThrow(refused(404));
    });
  });

  describe('list', () => {
    it('shows the links of one plan, newest first, with their expiry', async () => {
      await links.create(scope, { ...body, label: 'A', expires: '1h' }, NOW);
      await links.create(scope, { ...body, label: 'B' }, NOW + 5);

      const shown = links.list(scope, '1', NOW + 2 * HOUR);

      expect(shown.map((l) => [l.label, l.expired])).toEqual([['B', false], ['A', true]]);
    });

    it('refuses an id that is not a plan number', () => {
      expect(() => links.list(scope, 'abc')).toThrow(refused(404));
      expect(repo.callsTo('list')).toHaveLength(0);
    });
  });

  describe('revoke', () => {
    it('takes a link away, and says 404 the second time', async () => {
      const { link } = await links.create(scope, body, NOW);

      links.revoke(scope, link.id);

      expect(links.list(scope, '1')).toEqual([]);
      expect(() => links.revoke(scope, link.id)).toThrow(refused(404, 'not_found'));
    });
  });
});
