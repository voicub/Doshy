import { describe, expect, it, vi } from 'vitest';
import { FakeHomeAssistantService, MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { HA_ANSWER } from '@test/features/assist/domain/assist.fixture';
import { AssistGateway } from '@/features/assist/data/assist.gateway';
import { HttpError } from '@/core/services/http/http.errors';
import type { Socket } from '@/core/services/home-assistant/ha-ws-command.utils';

type Command = Record<string, unknown>;

/** A Home Assistant WebSocket that answers `conversation/agent/list` with `result` (or closes); what it was sent is recorded. */
function socketOf(sent: Command[], result: unknown): new (url: string) => Socket {
  return class FakeSocket implements Socket {
    onmessage: Socket['onmessage'] = null;
    onerror: Socket['onerror'] = null;
    onclose: Socket['onclose'] = null;
    constructor(_url: string) {
      queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ type: 'auth_required' }) }));
    }
    send(data: string) {
      const m = JSON.parse(data);
      if (m.type === 'auth') return void queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ type: 'auth_ok' }) }));
      sent.push(m);
      queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ id: m.id, type: 'result', success: true, result }) }));
    }
    close() {}
  };
}

const setup = (result: unknown = { agents: [] }) => {
  vi.stubEnv('DOSHY_HA_SHARED_WS', 'off'); // this file is about the gateway, not the shared session
  const sent: Command[] = [];
  const ha = new FakeHomeAssistantService();
  return { sent, ha, gateway: new AssistGateway(ha, socketOf(sent, result)) };
};

describe('AssistGateway.process', () => {
  it('posts the checked agent, language and follow-up with a 60 second abort signal', async () => {
    const { gateway } = setup();
    let seen: { path: string; init?: RequestInit } | null = null;
    const reply = await gateway.process(
      async (path, init) => {
        seen = { path, init };
        return Response.json(HA_ANSWER);
      },
      { text: 'hello', agentId: 'conversation.local', language: 'en', conversationId: 'abc' },
    );
    expect(seen).not.toBeNull();
    expect(seen!.path).toBe('conversation/process');
    expect(seen!.init?.method).toBe('POST');
    expect(seen!.init?.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(seen!.init?.body))).toEqual({ text: 'hello', agent_id: 'conversation.local', language: 'en', conversation_id: 'abc' });
    expect(reply).toMatchObject({ kind: 'done', speech: 'Done', conversationId: 'next' });
  });

  it('stops the call when the caller cancels', async () => {
    const { gateway } = setup();
    const caller = new AbortController();
    let signal: AbortSignal | undefined;
    await gateway.process(async (_path, init) => ((signal = init?.signal ?? undefined), Response.json(HA_ANSWER)), { text: 'hi' }, caller.signal);
    expect(signal?.aborted).toBe(false);
    caller.abort();
    expect(signal?.aborted).toBe(true);
  });

  it.each([
    [401, 'ha_auth', 'Home Assistant refused the token.'],
    [403, 'ha_auth', 'Home Assistant refused the token.'],
    [404, 'assist_missing', 'Assist is not set up in Home Assistant, or that agent is unavailable.'],
    [500, 'assist_failed', 'Home Assistant could not answer. Check that the chosen Assist agent is available.'],
  ])('maps a Home Assistant %i to %s without echoing the body', async (status, code, message) => {
    const { gateway } = setup();
    const error = await gateway.process(async () => new Response('secret private', { status }), { text: 'private' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 502, code, message });
  });

  it('refuses an answer that is not JSON, has no body or is over 128 KiB', async () => {
    const { gateway } = setup();
    const bad = { status: 502, code: 'assist_bad_reply', message: 'Home Assistant sent an unreadable Assist answer.' };
    await expect(gateway.process(async () => new Response('not json'), { text: 'hi' })).rejects.toMatchObject(bad);
    await expect(gateway.process(async () => new Response(null, { status: 200 }), { text: 'hi' })).rejects.toMatchObject(bad);
    const huge = JSON.stringify({ response: { response_type: 'query_answer', speech: { plain: { speech: 'x'.repeat(128 * 1024) } } } });
    await expect(gateway.process(async () => new Response(huge), { text: 'hi' })).rejects.toMatchObject(bad);
  });
});

describe('AssistGateway.agents', () => {
  it('lists the valid agents by name and carries Home Assistant\'s language', async () => {
    const { gateway, ha, sent } = setup({ agents: [{ id: 'b', name: 'Zulu' }, { id: 'a', name: 'Alpha' }, { id: '../x', name: 'bad' }] });
    ha.fetch = async (path) => (path === 'config' ? Response.json({ language: 'en' }) : new Response('', { status: 404 }));
    expect(await gateway.agents(MAIN_HA_HOME)).toEqual({ agents: [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Zulu' }], language: 'en' });
    expect(sent).toEqual([{ id: 1, type: 'conversation/agent/list' }]);
    expect(ha.callsTo('fetchOf')[0].args).toEqual([MAIN_HA_HOME]);
  });

  it.each([[{ language: '../en' }], [{ language: 5 }], [null]])('leaves the language out when the config has %j', async (config) => {
    const { gateway, ha } = setup();
    ha.fetch = async () => Response.json(config);
    expect(await gateway.agents(MAIN_HA_HOME)).toEqual({ agents: [] });
  });

  it('leaves the language out when the config cannot be read', async () => {
    const { gateway, ha } = setup();
    ha.fetch = async () => new Response('nope', { status: 500 });
    expect(await gateway.agents(MAIN_HA_HOME)).toEqual({ agents: [] });
  });
});
