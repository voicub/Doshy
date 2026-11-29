import { describe, expect, it } from 'vitest';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { NotificationsUseCase } from '@/features/alerts/data/notifications.usecase';
import { FakeNotificationsGateway } from '@test/features/alerts/domain/notifications.gateway.fake';
import { makeNotification } from '@test/features/alerts/domain/notification.fixture';

const req = new Request('http://doshy.test/api/ha/notifications');

function setup() {
  const ha = new FakeHomeAssistantService();
  const gateway = new FakeNotificationsGateway([makeNotification({ id: 'a' })]);
  return { ha, gateway, useCase: new NotificationsUseCase(gateway, ha) };
}

describe('NotificationsUseCase.list', () => {
  it('reads the notifications of the home the request is about', async () => {
    const { ha, gateway, useCase } = setup();
    ha.home = { ...ha.home, id: 'abc123def4' };
    const out = await useCase.list(req);
    expect(out.map((n) => n.id)).toEqual(['a']);
    expect((gateway.callsTo('read')[0].args[0] as { id: string }).id).toBe('abc123def4');
  });

  it('answers a second ask from the cache, one entry per home', async () => {
    const { ha, gateway, useCase } = setup();
    await useCase.list(req);
    await useCase.list(req);
    expect(gateway.callsTo('read')).toHaveLength(1);
    ha.home = { ...ha.home, id: 'other' };
    await useCase.list(req);
    expect(gateway.callsTo('read')).toHaveLength(2);
  });

  it('skips the cache when asked for a fresh list', async () => {
    const { gateway, useCase } = setup();
    await useCase.list(req);
    gateway.notifications = [makeNotification({ id: 'b' })];
    const out = await useCase.list(req, { fresh: true });
    expect(out.map((n) => n.id)).toEqual(['b']);
  });

  it('does not keep a failed read', async () => {
    const { gateway, useCase } = setup();
    gateway.failNext('read', new Error('down'));
    await expect(useCase.list(req)).rejects.toThrow('down');
    await expect(useCase.list(req)).resolves.toHaveLength(1);
  });

  it('lets an unknown home propagate without reading', async () => {
    const { ha, gateway, useCase } = setup();
    ha.resolveError = new Error('unknown home');
    await expect(useCase.list(req)).rejects.toThrow('unknown home');
    expect(gateway.callsTo('read')).toHaveLength(0);
  });
});
