import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeHomeAssistantService, MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeAssistGateway } from './assist.gateway.fake';
import { makeReply } from '@test/features/assist/domain/assist.fixture';
import { AssistUseCase } from '@/features/assist/data/assist.usecase';
import { HttpError } from '@/core/services/http/http.errors';
import { HttpService } from '@/core/services/http/http.service';

const GOOD = { confirm: true, text: 'hello' };
const post = (body: unknown, headers: Record<string, string> = {}, signal?: AbortSignal) =>
  new Request('http://doshy.local/api/ha/assist', {
    method: 'POST',
    headers: { host: 'doshy.local', 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal,
  });
const get = (headers: Record<string, string> = {}) =>
  new Request('http://doshy.local/api/ha/assist/agents', { headers: { host: 'doshy.local', ...headers } });

describe('AssistUseCase', () => {
  let now = 0;
  let ha: FakeHomeAssistantService;
  let gateway: FakeAssistGateway;
  let useCase: AssistUseCase;
  beforeEach(() => {
    now = 0;
    ha = new FakeHomeAssistantService();
    gateway = new FakeAssistGateway();
    useCase = new AssistUseCase(new HttpService(), ha, gateway, () => now);
  });

  describe('ask', () => {
    it('answers the gateway reply, never cached, for the sentence the person confirmed', async () => {
      gateway.reply = makeReply({ speech: 'Lights off', conversationId: 'c1' });
      const res = await useCase.ask(post({ ...GOOD, agent_id: 'conversation.local', conversation_id: 'abc', language: 'en' }));
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(await res.json()).toEqual(gateway.reply);
      expect(gateway.callsTo('process')[0].args[0]).toEqual({ text: 'hello', agentId: 'conversation.local', conversationId: 'abc', language: 'en' });
    });

    it.each([
      ['no confirm', { text: 'hello' }],
      ['too long', { confirm: true, text: 'x'.repeat(501) }],
      ['bad agent', { confirm: true, text: 'hi', agent_id: '../x' }],
      ['bad conversation', { confirm: true, text: 'hi', conversation_id: '../x' }],
    ])('refuses %s with 400 before Home Assistant is called', async (_name, body) => {
      const res = await useCase.ask(post(body));
      expect(res.status).toBe(400);
      expect(typeof (await res.json()).error).toBe('string');
      expect(gateway.callsTo('process')).toEqual([]);
    });

    it('refuses another origin (403) and a body over 4096 bytes (413)', async () => {
      const cross = await useCase.ask(post(GOOD, { origin: 'https://evil.test' }));
      expect(cross.status).toBe(403);
      expect(await cross.json()).toEqual({ error: 'This request did not come from the dashboard.', code: 'forbidden' });
      expect((await useCase.ask(post({ confirm: true, text: 'x'.repeat(9000) }))).status).toBe(413);
      expect(gateway.callsTo('process')).toEqual([]);
    });

    it('refuses a body that is not JSON', async () => {
      const req = new Request('http://doshy.local/api/ha/assist', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{nope' });
      const res = await useCase.ask(req);
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ code: 'bad_json' });
    });

    it('answers 403 in guest-only mode before reading the body', async () => {
      vi.stubEnv('DOSHY_GUEST_ONLY', '1');
      const res = await useCase.ask(post(GOOD));
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: 'Assist is unavailable in guest mode.' });
      expect(gateway.callsTo('process')).toEqual([]);
    });

    it('allows 20 requests, then 429, and refills with the injected clock', async () => {
      for (let n = 0; n < 20; n++) expect((await useCase.ask(post(GOOD))).status).toBe(200);
      const limited = await useCase.ask(post(GOOD));
      expect(limited.status).toBe(429);
      expect(await limited.json()).toEqual({ error: 'Too many Assist requests. Wait a moment and try again.' });
      now = 60_001;
      expect((await useCase.ask(post(GOOD))).status).toBe(200);
    });

    it('does not spend the bucket on a refused request', async () => {
      for (let n = 0; n < 30; n++) await useCase.ask(post({ text: 'no confirm' }));
      expect((await useCase.ask(post(GOOD))).status).toBe(200);
    });

    it('keeps the status and code of what Home Assistant refused', async () => {
      gateway.failNext('process', new HttpError(502, 'ha_auth', 'Home Assistant refused the token.'));
      const res = await useCase.ask(post(GOOD));
      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({ error: 'Home Assistant refused the token.', code: 'ha_auth' });
    });

    it('says Home Assistant did not answer for anything else, without echoing the failure', async () => {
      gateway.failNext('process', new Error('connect ECONNREFUSED secret-token'));
      const res = await useCase.ask(post(GOOD));
      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({ error: 'Home Assistant did not answer. Check its connection and Assist settings.' });
    });

    it('says it was cancelled when the person stopped waiting', async () => {
      const controller = new AbortController();
      const req = post(GOOD, {}, controller.signal);
      gateway.failNext('process', new Error('aborted'));
      controller.abort();
      const res = await useCase.ask(req);
      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({ error: 'Assist was cancelled. Home Assistant may already have carried it out.' });
    });

    it('refuses an unknown home first, with its own status', async () => {
      ha.fetchFor = () => {
        throw new HttpError(404, 'unknown_home', 'That home is not set up (any more).');
      };
      const res = await useCase.ask(post(GOOD));
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'That home is not set up (any more).', code: 'unknown_home' });
    });
  });

  describe('listAgents', () => {
    it('answers the agents and language of the home of the request, never cached', async () => {
      gateway.agentList = { agents: [{ id: 'a', name: 'Alpha' }], language: 'en' };
      const res = await useCase.listAgents(get());
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(await res.json()).toEqual({ agents: [{ id: 'a', name: 'Alpha' }], language: 'en' });
      expect(gateway.callsTo('agents')[0].args).toEqual([MAIN_HA_HOME]);
    });

    it('refuses another origin', async () => {
      const res = await useCase.listAgents(get({ origin: 'https://evil.test', 'sec-fetch-site': 'cross-site' }));
      expect(res.status).toBe(403);
      expect(gateway.callsTo('agents')).toEqual([]);
    });

    it('answers 403 in guest-only mode', async () => {
      vi.stubEnv('DOSHY_GUEST_ONLY', '1');
      const res = await useCase.listAgents(get());
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: 'Assist is unavailable in guest mode.' });
    });

    it('gives one generic sentence for every failure', async () => {
      const generic = { error: 'Assist is not set up in Home Assistant, its agent list is unavailable, or Home Assistant refused the token.' };
      gateway.failNext('agents', new Error('Home Assistant refused the token'));
      const first = await useCase.listAgents(get());
      expect(first.status).toBe(502);
      expect(await first.json()).toEqual(generic);
      ha.resolveError = new HttpError(404, 'unknown_home', 'That home is not set up (any more).');
      const second = await useCase.listAgents(get());
      expect(second.status).toBe(502);
      expect(await second.json()).toEqual(generic);
    });
  });
});
