import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  bindHomeScope,
  currentHome,
  haFetch,
  homeHeaders,
  homeKnown,
  onHomeChange,
  pinHome,
} from '@/core/services/home-assistant/ha-home.utils';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';

type Sent = { url: string; init: RequestInit };

function stubFetch() {
  const sent: Sent[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      sent.push({ url, init });
      return Response.json({});
    }),
  );
  return sent;
}

afterEach(() => bindHomeScope(null));

describe('haFetch', () => {
  it('sends a request for the main home without the home header', async () => {
    const sent = stubFetch();
    bindHomeScope(new FakeHomeScope(null));
    await haFetch('/api/ha/states', { cache: 'no-store' });
    expect(sent[0].url).toBe('/api/ha/states');
    expect(new Headers(sent[0].init.headers).has('x-doshy-home')).toBe(false);
    expect(sent[0].init.cache).toBe('no-store');
  });

  it('adds the home on screen to the request and keeps the headers the caller set', async () => {
    const sent = stubFetch();
    bindHomeScope(new FakeHomeScope('cabin'));
    await haFetch('/api/ha/zones', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
    });
    const headers = new Headers(sent[0].init.headers);
    expect(headers.get('x-doshy-home')).toBe('cabin');
    expect(headers.get('content-type')).toBe('application/json');
    expect(sent[0].init.method).toBe('POST');
  });

  it('waits until the plan on screen has said which home it shows', async () => {
    const sent = stubFetch();
    const scope = new FakeHomeScope('cabin');
    bindHomeScope(scope);
    const release = scope.holdNext('whenKnown');
    const pending = haFetch('/api/ha/states');
    await Promise.resolve();
    expect(sent).toHaveLength(0);
    release();
    await pending;
    expect(sent).toHaveLength(1);
  });

  it('asks the main home, at once, while no adapter is bound', async () => {
    const sent = stubFetch();
    await haFetch('/api/ha/states');
    expect(new Headers(sent[0].init.headers).has('x-doshy-home')).toBe(false);
  });
});

describe('the questions about the home on screen', () => {
  it('answers from the bound adapter', () => {
    const scope = new FakeHomeScope('cabin');
    bindHomeScope(scope);
    expect(currentHome()).toBe('cabin');
    expect(homeHeaders()).toEqual({ 'X-Doshy-Home': 'cabin' });
    scope.switchTo(null);
    expect(currentHome()).toBeNull();
    expect(homeHeaders()).toEqual({});
  });

  it('is the main home that waits for nothing before an adapter is bound', async () => {
    expect(currentHome()).toBeNull();
    expect(homeHeaders()).toEqual({});
    await expect(homeKnown()).resolves.toBeUndefined();
  });

  it('tells the listeners when another home comes on screen, until they unsubscribe', () => {
    const scope = new FakeHomeScope(null);
    bindHomeScope(scope);
    const heard: (string | null)[] = [];
    const off = onHomeChange((id) => heard.push(id));
    scope.switchTo('cabin');
    scope.switchTo('cabin');
    off();
    scope.switchTo(null);
    expect(heard).toEqual(['cabin']);
  });

  it('keeps the listeners of modules that loaded before the adapter was bound', () => {
    const heard: (string | null)[] = [];
    const off = onHomeChange((id) => heard.push(id));
    const scope = new FakeHomeScope(null);
    bindHomeScope(scope);
    scope.switchTo('cabin');
    off();
    scope.switchTo('garage');
    expect(heard).toEqual(['cabin']);
  });

  it('moves the listeners to another adapter and stops hearing the old one', () => {
    const first = new FakeHomeScope(null);
    const second = new FakeHomeScope(null);
    bindHomeScope(first);
    const heard: (string | null)[] = [];
    onHomeChange((id) => heard.push(id));
    bindHomeScope(second);
    first.switchTo('old');
    second.switchTo('new');
    expect(heard).toEqual(['new']);
  });

  it('pins the home for pages that name their own', () => {
    const scope = new FakeHomeScope(null);
    bindHomeScope(scope);
    pinHome('cabin');
    expect(scope.callsTo('pin')).toHaveLength(1);
    expect(currentHome()).toBe('cabin');
  });
});
