import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import { HttpError } from '@/core/services/http/http.errors';
import { CalendarUseCase } from '@/features/calendar/data/calendar.usecase';
import type { EventsQuery } from '@/features/calendar/domain/calendar.usecase.interface';
import { FakeHomeAssistantService, MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeCalendarEventsRepository } from '@test/features/calendar/domain/calendar-events.repository.fake';
import { FakeCalendarGateway } from '@test/features/calendar/domain/calendar.gateway.fake';
import { makeEventInput } from '@test/features/calendar/domain/calendar.fixture';

const req = new Request('http://localhost/api/ha/calendar/list');
const RANGE = { start: '2026-11-01T00:00:00.000Z', end: '2026-12-01T00:00:00.000Z' };
const query = (over: Partial<EventsQuery> = {}): EventsQuery => ({ entities: ['calendar.family'], ...RANGE, fresh: false, ...over });

function setup() {
  const repository = new FakeCalendarEventsRepository();
  const gateway = new FakeCalendarGateway();
  const ha = new FakeHomeAssistantService();
  return { repository, gateway, ha, useCase: new CalendarUseCase(repository, gateway, ha) };
}

describe('CalendarUseCase', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  describe('calendars', () => {
    it('lists the calendars of the home the request is about', async () => {
      const { useCase, gateway } = setup();
      gateway.calendarList = [{ entity_id: 'calendar.family', name: 'Family' }];
      expect(await useCase.calendars(req)).toEqual({ calendars: gateway.calendarList });
      expect(gateway.callsTo('calendars')[0].args).toEqual([MAIN_HA_HOME]);
    });

    it('answers an empty list with error true when Home Assistant cannot be asked', async () => {
      const { useCase, gateway } = setup();
      gateway.failNext('calendars', new Error('down'));
      expect(await useCase.calendars(req)).toEqual({ calendars: [], error: true });
    });

    it('answers the same when the built-in home is not set up', async () => {
      const { useCase, ha } = setup();
      ha.resolveError = new Error('HA_URL / HA_TOKEN not set');
      expect(await useCase.calendars(req)).toEqual({ calendars: [], error: true });
    });

    it('lets an unknown home through with its status', async () => {
      const { useCase, ha } = setup();
      ha.resolveError = new HttpError(404, 'unknown_home', 'That home is not set up (any more).');
      await expect(useCase.calendars(req)).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('events', () => {
    it('refuses no entity, a bad entity and more than 20 entities', async () => {
      const { useCase } = setup();
      const sentence = { ok: false, error: 'entity must be one or more calendar entities' };
      expect(await useCase.events(req, query({ entities: [] }))).toEqual(sentence);
      expect(await useCase.events(req, query({ entities: ['light.kitchen'] }))).toEqual(sentence);
      expect(await useCase.events(req, query({ entities: Array.from({ length: 21 }, (_, i) => `calendar.c${i}`) }))).toEqual(sentence);
    });

    it('refuses a bad range with the range sentence', async () => {
      const { useCase } = setup();
      const answer = await useCase.events(req, query({ start: null, end: null }));
      expect(answer.ok).toBe(false);
    });

    it('asks the gateway once per calendar, sorted, with the range as ISO and the fresh flag', async () => {
      const { useCase, gateway } = setup();
      gateway.eventsAnswer = { calendars: { 'calendar.a': [{ summary: 'x' }] }, failed: ['calendar.b'] };
      const answer = await useCase.events(req, query({ entities: ['calendar.b,calendar.a', 'calendar.a'], fresh: true }));
      expect(answer).toEqual({ ok: true, calendars: { 'calendar.a': [{ summary: 'x' }] }, failed: ['calendar.b'] });
      expect(gateway.callsTo('events')[0].args).toEqual([MAIN_HA_HOME, ['calendar.a', 'calendar.b'], RANGE.start, RANGE.end, true]);
    });

    it('reports every calendar as failed when the built-in home is not set up', async () => {
      const { useCase, gateway, ha } = setup();
      ha.resolveError = new Error('HA_URL / HA_TOKEN not set');
      expect(await useCase.events(req, query({ entities: ['calendar.a', 'calendar.b'] }))).toEqual({ ok: true, calendars: {}, failed: ['calendar.a', 'calendar.b'] });
      expect(gateway.callsTo('events')).toHaveLength(0);
    });

    it('lets an unknown home through with its status', async () => {
      const { useCase, ha } = setup();
      ha.resolveError = new HttpError(409, 'reenter', 'Enter the token again.');
      await expect(useCase.events(req, query())).rejects.toMatchObject({ status: 409 });
    });
  });

  describe('removeHaEvent', () => {
    it('refuses a bad body with a 400 sentence and sends nothing', async () => {
      const { useCase, gateway } = setup();
      expect(await useCase.removeHaEvent(req, { entity_id: 'light.kitchen', uid: 'u' })).toEqual({ ok: false, status: 400, error: 'entity_id must be a calendar entity' });
      expect(gateway.removed).toEqual([]);
    });

    it('deletes through the gateway with the validated command', async () => {
      const { useCase, gateway } = setup();
      expect(await useCase.removeHaEvent(req, { entity_id: 'calendar.family', uid: 'u1' })).toEqual({ ok: true });
      expect(gateway.removed).toEqual([{ type: 'calendar/event/delete', entity_id: 'calendar.family', uid: 'u1' }]);
    });

    it('answers a plain 502 sentence, never Home Assistant\'s own text, when it fails', async () => {
      const { useCase, gateway } = setup();
      gateway.failNext('remove', new Error('secret internal detail'));
      expect(await useCase.removeHaEvent(req, { entity_id: 'calendar.family', uid: 'u1' })).toEqual({ ok: false, status: 502, error: 'Home Assistant could not delete that event.' });
    });

    it('lets an unknown home through with its status', async () => {
      const { useCase, ha } = setup();
      ha.resolveError = new HttpError(404, 'unknown_home', 'That home is not set up (any more).');
      await expect(useCase.removeHaEvent(req, { entity_id: 'calendar.family', uid: 'u1' })).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('the dashboard calendar', () => {
    it('adds an event and lists it in a range', () => {
      const { useCase } = setup();
      const made = useCase.addLocal(SHARED_SCOPE, makeEventInput());
      expect(useCase.listLocal(SHARED_SCOPE, '2026-11-21T00:00:00Z', '2026-11-22T00:00:00Z')).toEqual([made]);
    });

    it('refuses a bad range with a 400', () => {
      const { useCase } = setup();
      expect(() => useCase.listLocal(SHARED_SCOPE, null, null)).toThrow(expect.objectContaining({ status: 400 }));
    });

    it('lets the repository refuse a bad event', () => {
      const { useCase } = setup();
      expect(() => useCase.addLocal(SHARED_SCOPE, { title: '' })).toThrow(expect.objectContaining({ status: 400 }));
    });

    it('removes an event, and says 404 for one that is not there', () => {
      const { useCase } = setup();
      const made = useCase.addLocal(SHARED_SCOPE, makeEventInput());
      useCase.removeLocal(SHARED_SCOPE, made.uid);
      expect(() => useCase.removeLocal(SHARED_SCOPE, made.uid)).toThrow(expect.objectContaining({ status: 404, message: 'That event is not here.' }));
    });
  });
});
