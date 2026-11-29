import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { makeReply } from '@test/features/assist/domain/assist.fixture';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { AssistHttpRepository } from '@/features/assist/data/assist.http.repository';
import { REPLAY_OFF, setReplaying } from '@/features/replay/domain/replay-gate.utils';

type Sent = { url: string; init: RequestInit };

/** Stubs `fetch` with the replies in order and records what was sent. */
function stubFetch(...replies: Response[]) {
  const sent: Sent[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      sent.push({ url, init });
      return replies.shift() ?? Response.json({});
    }),
  );
  return sent;
}

const signal = () => new AbortController().signal;
const SERVER_REPLY = makeReply({ conversationId: 'next' });

describe('AssistHttpRepository', () => {
  const repo = new AssistHttpRepository();
  beforeEach(() => bindHomeScope(new FakeHomeScope('upstairs')));
  afterEach(() => {
    bindHomeScope(null);
    setReplaying(false);
  });

  describe('agents', () => {
    it('reads the agents and the language of the home on screen', async () => {
      const sent = stubFetch(Response.json({ agents: [{ id: 'b', name: 'Zulu' }, { id: 'a', name: 'Alpha' }], language: 'de' }));
      expect(await repo.agents(signal())).toEqual({ agents: [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Zulu' }], language: 'de' });
      expect(sent[0].url).toBe('/api/ha/assist/agents');
      expect(sent[0].init.signal).toBeInstanceOf(AbortSignal);
      expect(new Headers(sent[0].init.headers).get('x-doshy-home')).toBe('upstairs');
    });

    it('has no language when the server sends none', async () => {
      stubFetch(Response.json({ agents: [] }));
      expect((await repo.agents(signal())).language).toBeUndefined();
    });

    it('fails with the sentence of the server, or a plain one', async () => {
      stubFetch(Response.json({ error: 'Assist is not set up.' }, { status: 502 }), Response.json([], { status: 500 }));
      await expect(repo.agents(signal())).rejects.toThrow('Assist is not set up.');
      await expect(repo.agents(signal())).rejects.toThrow('Assist agent list is unavailable.');
    });
  });

  describe('ask', () => {
    it('sends the confirmed sentence with the checked agent, conversation and language', async () => {
      const sent = stubFetch(Response.json(SERVER_REPLY));
      const reply = await repo.ask({ text: 'hello', agentId: 'conversation.local', conversationId: 'abc', language: 'en' }, signal());
      expect(reply).toEqual(SERVER_REPLY);
      expect(sent[0].url).toBe('/api/ha/assist');
      expect(sent[0].init.method).toBe('POST');
      expect(Object.keys(JSON.parse(String(sent[0].init.body)))).toEqual(['confirm', 'text', 'agent_id', 'conversation_id', 'language']);
      expect(JSON.parse(String(sent[0].init.body))).toEqual({ confirm: true, text: 'hello', agent_id: 'conversation.local', conversation_id: 'abc', language: 'en' });
    });

    it('leaves out what was not chosen', async () => {
      const sent = stubFetch(Response.json(SERVER_REPLY));
      await repo.ask({ text: 'hello' }, signal());
      expect(JSON.parse(String(sent[0].init.body))).toEqual({ confirm: true, text: 'hello' });
    });

    it('sends nothing during a history replay', async () => {
      const sent = stubFetch(Response.json(SERVER_REPLY));
      setReplaying(true);
      await expect(repo.ask({ text: 'hello' }, signal())).rejects.toThrow(REPLAY_OFF);
      expect(sent).toEqual([]);
    });

    it('fails with the sentence of the server, or a plain one', async () => {
      stubFetch(Response.json({ error: 'Too many Assist requests.' }, { status: 429 }), Response.json({}, { status: 502 }));
      await expect(repo.ask({ text: 'hi' }, signal())).rejects.toThrow('Too many Assist requests.');
      await expect(repo.ask({ text: 'hi' }, signal())).rejects.toThrow('Home Assistant could not answer.');
    });

    it('refuses an answer that is not a reply', async () => {
      stubFetch(Response.json({ kind: 'surprise' }));
      await expect(repo.ask({ text: 'hi' }, signal())).rejects.toThrow('Home Assistant sent an unreadable Assist answer.');
    });
  });
});
