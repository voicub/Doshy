import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import { forgetKeys } from '@/core/services/home-assistant/secret-box.utils';
import { HttpError } from '@/core/services/http/http.errors';
import { HomesUseCase } from '@/features/homes/data/homes.usecase';
import { FakeDatabaseService } from '@test/core/services/db/database.service.fake';
import { tempDb } from '@test/core/services/db/test-db.harness';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';

const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.first-token-payload.sig-a1b2';
const NEW_HOME = { name: 'Holiday house', url: 'http://192.168.7.5:8123', token: TOKEN };

/** What a call that must fail threw (undefined when it did not). */
const thrown = (fn: () => unknown): unknown => {
  try {
    fn();
  } catch (e) {
    return e;
  }
  return undefined;
};

const refusedWith = (status: number) => (e: unknown) => e instanceof HttpError && e.status === status && e.message.length > 8;

describe('HomesUseCase', () => {
  let temp: { db: DatabaseSync; cleanup: () => void };
  let ha: FakeHomeAssistantService;
  let homes: HomesUseCase;

  beforeEach(() => {
    temp = tempDb();
    ha = new FakeHomeAssistantService();
    homes = new HomesUseCase(new FakeDatabaseService(temp.db), ha);
  });
  afterEach(() => {
    forgetKeys();
    temp.cleanup();
    vi.unstubAllEnvs();
  });

  describe('overview', () => {
    it('is the built-in home and no extra home on a fresh server', () => {
      vi.stubEnv('HA_URL', 'http://ha.local:8123');
      vi.stubEnv('HA_TOKEN', 'x');
      expect(homes.overview(SHARED_SCOPE)).toEqual({
        main: { name: 'Main home', configured: true },
        homes: [],
        locked: null,
      });
    });

    it('says the built-in home is not set up when the server has no address or token', () => {
      vi.stubEnv('HA_URL', '');
      vi.stubEnv('HA_TOKEN', '');
      expect(homes.overview(SHARED_SCOPE).main.configured).toBe(false);
    });

    it('lists extra homes without a token and says why homes cannot be added when they cannot', async () => {
      await homes.add(SHARED_SCOPE, NEW_HOME);
      vi.stubEnv('DOSHY_ALLOW_CUSTOM_HA', '0');
      const { homes: list, locked } = homes.overview(SHARED_SCOPE);
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({ name: 'Holiday house', hint: 'a1b2', plans: 0 });
      expect(JSON.stringify(list)).not.toContain(TOKEN);
      expect(locked).toContain('DOSHY_ALLOW_CUSTOM_HA=0');
    });
  });

  describe('assertEditable', () => {
    it('refuses with 403 when the server has switched extra homes off', () => {
      vi.stubEnv('DOSHY_ALLOW_CUSTOM_HA', '0');
      expect(thrown(() => homes.assertEditable())).toMatchObject({ status: 403 });
    });

    it('refuses a guest-only copy', () => {
      vi.stubEnv('DOSHY_GUEST_ONLY', '1');
      expect(thrown(() => homes.assertEditable())).toMatchObject({ status: 403 });
    });

    it('lets homes be changed by default', () => {
      expect(() => homes.assertEditable()).not.toThrow();
    });
  });

  describe('add', () => {
    it('keeps the home and hands back what the screen may know', async () => {
      const home = await homes.add(SHARED_SCOPE, NEW_HOME);
      expect(home).toMatchObject({ name: 'Holiday house', url: 'http://192.168.7.5:8123', hint: 'a1b2' });
      expect(Object.keys(home)).not.toContain('token');
    });

    it.each([[null], [{}], [{ ...NEW_HOME, name: '' }], [{ ...NEW_HOME, token: 'has space' }], [{ ...NEW_HOME, url: 'ftp://x' }]])(
      'refuses %j with a 400',
      async (body) => {
        await expect(homes.add(SHARED_SCOPE, body)).rejects.toSatisfy(refusedWith(400));
      },
    );

    it('refuses the name of the built-in home, and a name that is taken', async () => {
      await expect(homes.add(SHARED_SCOPE, { ...NEW_HOME, name: 'main home' })).rejects.toSatisfy(refusedWith(400));
      await homes.add(SHARED_SCOPE, NEW_HOME);
      await expect(homes.add(SHARED_SCOPE, { ...NEW_HOME, name: 'HOLIDAY house' })).rejects.toSatisfy(refusedWith(409));
    });

    it('refuses an address that is not allowed', async () => {
      await expect(homes.add(SHARED_SCOPE, { ...NEW_HOME, url: 'http://169.254.169.254' })).rejects.toSatisfy(
        refusedWith(400),
      );
    });
  });

  describe('update', () => {
    it('renames a home', async () => {
      const { id } = await homes.add(SHARED_SCOPE, NEW_HOME);
      expect((await homes.update(SHARED_SCOPE, id, { name: 'Cabin' })).name).toBe('Cabin');
    });

    it('refuses an empty change with the sentence the screen shows', async () => {
      const { id } = await homes.add(SHARED_SCOPE, NEW_HOME);
      await expect(homes.update(SHARED_SCOPE, id, {})).rejects.toMatchObject({
        status: 400,
        code: 'bad_request',
        message: 'Nothing to change.',
      });
    });

    it('needs the token again for another address', async () => {
      const { id } = await homes.add(SHARED_SCOPE, NEW_HOME);
      await expect(homes.update(SHARED_SCOPE, id, { url: 'http://192.168.9.9:8123' })).rejects.toSatisfy(refusedWith(400));
      const moved = await homes.update(SHARED_SCOPE, id, { url: 'http://192.168.9.9:8123', token: TOKEN });
      expect(moved.url).toBe('http://192.168.9.9:8123');
    });

    it('is a 404 for a home that is not set up', async () => {
      await expect(homes.update(SHARED_SCOPE, 'nope12345', { name: 'x' })).rejects.toSatisfy(refusedWith(404));
    });
  });

  describe('remove', () => {
    it('deletes a home, and a second delete is a 404', async () => {
      const { id } = await homes.add(SHARED_SCOPE, NEW_HOME);
      homes.remove(SHARED_SCOPE, id, false);
      expect(homes.overview(SHARED_SCOPE).homes).toEqual([]);
      expect(thrown(() => homes.remove(SHARED_SCOPE, id, false))).toMatchObject({ status: 404 });
    });
  });

  describe('test', () => {
    it('tries a new address with the token it was given', async () => {
      const result = await homes.test(SHARED_SCOPE, { url: 'http://192.168.7.5:8123', token: TOKEN });
      expect(result).toEqual({ ok: true, version: '2025.1.0', locationName: 'Home' });
      expect(ha.callsTo('probe')[0].args).toEqual(['http://192.168.7.5:8123', TOKEN]);
    });

    it('tries a saved home with its own token and remembers how it went', async () => {
      const { id } = await homes.add(SHARED_SCOPE, NEW_HOME);
      ha.probeResult = { ok: false, error: 'Home Assistant refused the token.' };
      await homes.test(SHARED_SCOPE, { id });
      expect(ha.callsTo('probe')[0].args).toEqual(['http://192.168.7.5:8123', TOKEN]);
      expect(homes.overview(SHARED_SCOPE).homes[0].lastError).toBe('Home Assistant refused the token.');
    });

    it('never sends a saved token to another address', async () => {
      const { id } = await homes.add(SHARED_SCOPE, NEW_HOME);
      await expect(homes.test(SHARED_SCOPE, { id, url: 'http://10.0.0.99:8123' })).rejects.toSatisfy(refusedWith(400));
      expect(ha.callsTo('probe')).toHaveLength(0);
    });

    it('does not record the outcome of a try with another address', async () => {
      const { id } = await homes.add(SHARED_SCOPE, NEW_HOME);
      ha.probeResult = { ok: false, error: 'nope' };
      await homes.test(SHARED_SCOPE, { id, url: 'http://192.168.7.5:9000', token: TOKEN });
      expect(homes.overview(SHARED_SCOPE).homes[0].lastError).toBeNull();
    });

    it.each([[null], ['x'], [{ id: 5 }], [{ id: 'Nope!' }], [{ url: 'http://a' }]])('refuses %j with a 400', async (body) => {
      await expect(homes.test(SHARED_SCOPE, body)).rejects.toSatisfy(refusedWith(400));
    });

    it('is a 404 for a home that is not set up', async () => {
      await expect(homes.test(SHARED_SCOPE, { id: 'abc12345' })).rejects.toSatisfy(refusedWith(404));
    });
  });
});
