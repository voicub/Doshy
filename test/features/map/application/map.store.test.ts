import { MapClientError } from '@/features/map/domain/map.errors';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeMapRepository } from '@test/features/map/domain/map.repository.fake';
import {
  makeHomeZoneRow,
  makePersonRow,
  makeTrackerRow,
  makeZoneRow,
} from '@test/features/map/domain/map-zones.fixture';
import { MAP_TYPES } from '@/features/map/domain/map.types';
import type { IMapRepository } from '@/features/map/domain/map.repository.interface';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const refreshStates = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@/features/plans/application/plans.store', () => ({
  useStore: { getState: () => ({ refreshStates }) },
}));

type Seed = ConstructorParameters<typeof FakeMapRepository>[0];

/** A fresh store on a fake repository; `loaded` also runs the first read, as the Map screen does when it opens. */
async function load(seed: Seed = {}, loaded = false) {
  vi.resetModules();
  const repo = bindFake<IMapRepository>(
    MAP_TYPES.MapRepository,
    new FakeMapRepository(seed),
  ) as FakeMapRepository;
  const { useMapUi } = await import('@/features/map/application/map.store');
  if (loaded) await useMapUi.getState().actions.init();
  return {
    repo,
    useMapUi,
    state: () => useMapUi.getState(),
    actions: () => useMapUi.getState().actions,
  };
}

const GYM = makeZoneRow();
const ANN = makePersonRow();
const PHONE = makeTrackerRow();

describe('map store', () => {
  beforeEach(() => {
    resetFakes();
    refreshStates.mockClear();
  });

  describe('init', () => {
    it('reads zones, people and trackers and marks the first read done', async () => {
      const { state, actions } = await load({
        zones: [makeHomeZoneRow(), GYM],
        persons: [ANN],
        trackers: [PHONE],
      });
      await actions().init();
      expect(state()).toMatchObject({
        zones: [makeHomeZoneRow(), GYM],
        persons: [ANN],
        trackers: [PHONE],
        loading: false,
        ready: true,
        loadError: null,
        editError: null,
      });
    });

    it('shows loading while the lists are on their way', async () => {
      const { repo, state, actions } = await load();
      const release = repo.holdNext('readZones');
      const pending = actions().init();
      expect(state()).toMatchObject({ loading: true, ready: false });
      release();
      await pending;
      expect(state().loading).toBe(false);
    });

    it('keeps the reason editing is off', async () => {
      const { repo, state, actions } = await load({ zones: [GYM] });
      repo.editError = 'Not an administrator.';
      await actions().init();
      expect(state().editError).toBe('Not an administrator.');
    });

    it('says why it failed, and is still ready so the view can show the error', async () => {
      const { repo, state, actions } = await load();
      repo.failNext('readPersons', new MapClientError('Doshy could not be reached.'));
      await actions().init();
      expect(state()).toMatchObject({
        loading: false,
        ready: true,
        loadError: 'Doshy could not be reached.',
      });
    });

    it('a quiet reload that fails leaves what is on screen alone', async () => {
      const { repo, state, actions } = await load({ zones: [GYM] }, true);
      repo.failNext('readZones');
      await actions().load(true);
      expect(state()).toMatchObject({ zones: [GYM], loadError: null, loading: false });
    });
  });

  describe('adding a zone', () => {
    it('places a draft where the map was tapped, rounded to about 11 cm', async () => {
      const { state, actions } = await load({}, true);
      actions().startAddZone();
      expect(state().adding).toBe(true);
      actions().placeZone(48.123456789, 11.987654321);
      expect(state()).toMatchObject({
        adding: false,
        sel: { kind: 'zone', id: 'new' },
        work: {
          entityId: null,
          zoneId: null,
          fields: { name: '', latitude: 48.123457, longitude: 11.987654, radius: 100 },
        },
      });
    });

    it('sends the named draft, selects the new zone and refreshes afterwards', async () => {
      const { repo, state, actions } = await load({}, true);
      actions().placeZone(3, 4);
      actions().patchZone({ name: 'Gym', radius: 50 });
      await actions().saveZone();
      expect(repo.callsTo('createZone')[0].args[0]).toMatchObject({
        name: 'Gym',
        latitude: 3,
        longitude: 4,
        radius: 50,
      });
      expect(state()).toMatchObject({
        busy: false,
        work: null,
        zones: [expect.objectContaining({ name: 'Gym' })],
        notice: { text: 'Zone Gym added.', bad: false },
      });
      expect(state().sel).toEqual({ kind: 'zone', id: state().zones[0].entityId });
      expect(refreshStates).toHaveBeenCalled();
      await vi.waitFor(() => expect(repo.callsTo('readZones')).toHaveLength(2));
    });

    it('keeps the draft with a sentence when it cannot be added, so it can be fixed and tried again', async () => {
      const { repo, state, actions } = await load({}, true);
      actions().placeZone(3, 4);
      actions().patchZone({ name: 'Gym' });
      repo.failNext('createZone', new MapClientError('Home Assistant says no.'));
      await actions().saveZone();
      expect(state()).toMatchObject({
        busy: false,
        zones: [],
        work: { entityId: null, fields: { name: 'Gym' } },
        notice: { text: 'The zone was not added: Home Assistant says no.', bad: true },
      });
    });

    it('tells a missing name in words before anything is sent', async () => {
      const { repo, state, actions } = await load({}, true);
      actions().placeZone(3, 4);
      await actions().saveZone();
      expect(state().notice).toEqual({
        text: 'The zone was not added: The name needs 1 to 64 characters.',
        bad: true,
      });
      expect(repo.zones).toEqual([]);
    });

    it('cancelling a new zone removes it and its selection', async () => {
      const { state, actions } = await load({}, true);
      actions().placeZone(3, 4);
      actions().cancelZone();
      expect(state()).toMatchObject({ work: null, sel: null });
    });

    it('cancelAddZone stops waiting for a tap', async () => {
      const { state, actions } = await load({}, true);
      actions().startAddZone();
      actions().cancelAddZone();
      expect(state().adding).toBe(false);
    });
  });

  describe('editing a zone', () => {
    it('sends only the changed fields and shows the saved row', async () => {
      const { repo, state, actions } = await load({ zones: [GYM] }, true);
      actions().select({ kind: 'zone', id: GYM.entityId });
      actions().patchZone({ radius: 75 }, GYM);
      expect(state().work?.fields.radius).toBe(75);
      expect(repo.callsTo('updateZone')).toHaveLength(0); // nothing is sent until Save
      await actions().saveZone();
      expect(repo.callsTo('updateZone')[0].args[0]).toEqual({ zoneId: 'gym', radius: 75 });
      expect(state()).toMatchObject({
        work: null,
        busy: false,
        zones: [{ ...GYM, radius: 75 }],
        notice: { text: 'Zone Gym saved.', bad: false },
      });
    });

    it('says "Nothing changed." and sends nothing when the form equals the saved zone', async () => {
      const { repo, state, actions } = await load({ zones: [GYM] }, true);
      actions().patchZone({ name: 'Gym ' }, GYM);
      await actions().saveZone();
      expect(repo.callsTo('updateZone')).toHaveLength(0);
      expect(state()).toMatchObject({
        work: null,
        notice: { text: 'Nothing changed.', bad: false },
      });
    });

    it('puts the zone back and says so when Home Assistant refuses', async () => {
      const { repo, state, actions } = await load({ zones: [GYM] }, true);
      actions().patchZone({ name: 'Fitness' }, GYM);
      repo.failNext('updateZone', new MapClientError('Home Assistant did not accept that change.'));
      await actions().saveZone();
      expect(state()).toMatchObject({
        busy: false,
        zones: [GYM],
        notice: {
          text: 'Zone Fitness was not saved: Home Assistant did not accept that change. It is back as it was.',
          bad: true,
        },
      });
    });

    it('shows the change at once, is busy meanwhile and ignores a second save', async () => {
      const { repo, state, actions } = await load({ zones: [GYM] }, true);
      actions().patchZone({ radius: 75 }, GYM);
      const release = repo.holdNext('updateZone');
      const saving = actions().saveZone();
      expect(state()).toMatchObject({ busy: true, notice: null, zones: [{ ...GYM, radius: 75 }] });
      await actions().saveZone();
      expect(repo.callsTo('updateZone')).toHaveLength(1);
      release();
      await saving;
      expect(state().busy).toBe(false);
    });

    it('does nothing when no zone is being edited', async () => {
      const { repo, state, actions } = await load({ zones: [GYM] }, true);
      await actions().saveZone();
      expect(repo.callsTo('updateZone')).toHaveLength(0);
      expect(state().notice).toBeNull();
    });
  });

  describe('deleting a zone', () => {
    it('removes it from the list at once, then confirms', async () => {
      const { repo, state, actions } = await load({ zones: [makeHomeZoneRow(), GYM] }, true);
      actions().select({ kind: 'zone', id: GYM.entityId });
      const release = repo.holdNext('deleteZone');
      const deleting = actions().removeZone(GYM);
      expect(state()).toMatchObject({ busy: true, sel: null, zones: [makeHomeZoneRow()] });
      release();
      await deleting;
      expect(repo.callsTo('deleteZone')[0].args).toEqual(['gym']);
      expect(state()).toMatchObject({
        busy: false,
        notice: { text: 'Zone Gym deleted.', bad: false },
      });
    });

    it('brings the zone back with a sentence when it cannot be deleted', async () => {
      const { repo, state, actions } = await load({ zones: [GYM] }, true);
      repo.failNext('deleteZone', new MapClientError('That zone cannot be edited here.'));
      await actions().removeZone(GYM);
      expect(state()).toMatchObject({
        zones: [GYM],
        notice: {
          text: 'Zone Gym was not deleted: That zone cannot be edited here. It is back as it was.',
          bad: true,
        },
      });
    });

    it('never tries a zone that is not stored in Home Assistant (no zone id)', async () => {
      const home = makeHomeZoneRow();
      const { repo, state, actions } = await load({ zones: [home] }, true);
      await actions().removeZone(home);
      expect(repo.callsTo('deleteZone')).toHaveLength(0);
      expect(state().zones).toEqual([home]);
    });
  });

  describe('select', () => {
    it('chooses a zone or person, clears the editor and can ask the view to fly there', async () => {
      const { state, actions } = await load({ zones: [GYM], persons: [ANN] }, true);
      actions().select(
        { kind: 'person', id: ANN.entityId },
        { latitude: 1, longitude: 2, radius: 150 },
      );
      expect(state()).toMatchObject({
        sel: { kind: 'person', id: 'person.ann' },
        work: null,
        flyTo: { latitude: 1, longitude: 2, radius: 150 },
      });
    });

    it('refuses to leave a zone with unsaved changes, naming it', async () => {
      const { state, actions } = await load(
        { zones: [GYM, makeZoneRow({ entityId: 'zone.work', zoneId: 'work', name: 'Work' })] },
        true,
      );
      actions().select({ kind: 'zone', id: GYM.entityId });
      actions().patchZone({ radius: 75 }, GYM);
      actions().select({ kind: 'zone', id: 'zone.work' });
      expect(state().sel).toEqual({ kind: 'zone', id: GYM.entityId });
      expect(state().work?.fields.radius).toBe(75);
      expect(state().notice).toEqual({
        text: 'You have unsaved changes to Gym. Save or cancel them first.',
        bad: true,
      });
    });

    it('refuses to leave an unsaved new zone', async () => {
      const { state, actions } = await load({ zones: [GYM] }, true);
      actions().placeZone(3, 4);
      actions().select(null);
      expect(state().sel).toEqual({ kind: 'zone', id: 'new' });
      expect(state().notice?.text).toBe(
        'You have unsaved changes to the new zone. Save or cancel them first.',
      );
    });

    it('leaves once the changes are cancelled', async () => {
      const { state, actions } = await load({ zones: [GYM] }, true);
      actions().select({ kind: 'zone', id: GYM.entityId });
      actions().patchZone({ radius: 75 }, GYM);
      actions().cancelZone();
      expect(state().work).toBeNull();
      expect(state().sel).toEqual({ kind: 'zone', id: GYM.entityId }); // an edited zone stays selected, back as saved
      actions().select(null);
      expect(state().sel).toBeNull();
    });

    it('the same one again keeps its edits (a tap on the zone being edited)', async () => {
      const { state, actions } = await load({ zones: [GYM] }, true);
      actions().select({ kind: 'zone', id: GYM.entityId });
      actions().patchZone({ radius: 75 }, GYM);
      actions().select(
        { kind: 'zone', id: GYM.entityId },
        { latitude: 3, longitude: 4, radius: 75 },
      );
      expect(state().work?.fields.radius).toBe(75);
      expect(state().notice).toBeNull();
      expect(state().flyTo).toMatchObject({ latitude: 3, longitude: 4 });
    });

    it('does nothing while a save is on its way', async () => {
      const { repo, state, actions } = await load({ zones: [GYM], persons: [ANN] }, true);
      actions().select({ kind: 'zone', id: GYM.entityId });
      actions().patchZone({ radius: 75 }, GYM);
      const release = repo.holdNext('updateZone');
      const saving = actions().saveZone();
      actions().select({ kind: 'person', id: ANN.entityId });
      expect(state().sel).toEqual({ kind: 'zone', id: GYM.entityId });
      release();
      await saving;
    });
  });

  describe('persons', () => {
    it('adds a person with the trackers that exist and selects them', async () => {
      const { repo, state, actions } = await load({ trackers: [PHONE] }, true);
      expect(await actions().addPerson('Bob', [PHONE.entityId])).toBe(true);
      expect(repo.callsTo('createPerson')[0].args[0]).toEqual({
        name: 'Bob',
        deviceTrackers: [PHONE.entityId],
      });
      expect(state()).toMatchObject({
        busy: false,
        persons: [expect.objectContaining({ name: 'Bob', deviceTrackers: [PHONE.entityId] })],
        notice: { text: 'Bob added.', bad: false },
      });
      expect(state().sel?.kind).toBe('person');
    });

    it('refuses a tracker Home Assistant does not report, in words', async () => {
      const { state, actions } = await load({ trackers: [PHONE] }, true);
      expect(await actions().addPerson('Bob', ['device_tracker.ghost'])).toBe(false);
      expect(state()).toMatchObject({ persons: [], busy: false });
      expect(state().notice).toMatchObject({ bad: true });
      expect(state().notice?.text).toMatch(/^The person was not added: /);
    });

    it('changes a person and shows the stored row', async () => {
      const { repo, state, actions } = await load({ persons: [ANN], trackers: [PHONE] }, true);
      expect(await actions().savePerson(ANN, { name: 'Ann B' })).toBe(true);
      expect(repo.callsTo('updatePerson')[0].args[0]).toEqual({ personId: 'ann', name: 'Ann B' });
      expect(state()).toMatchObject({
        persons: [{ ...ANN, name: 'Ann B' }],
        notice: { text: 'Ann B saved.', bad: false },
      });
    });

    it('puts a person back with a sentence when saving fails', async () => {
      const { repo, state, actions } = await load({ persons: [ANN] }, true);
      repo.failNext(
        'updatePerson',
        new MapClientError('Home Assistant did not accept that change.'),
      );
      expect(await actions().savePerson(ANN, { name: 'Ann B' })).toBe(false);
      expect(state()).toMatchObject({
        persons: [ANN],
        notice: {
          text: 'Ann B was not saved: Home Assistant did not accept that change. It is back as it was.',
          bad: true,
        },
      });
    });

    it('deletes a person and leaves the selection', async () => {
      const { repo, state, actions } = await load({ persons: [ANN] }, true);
      actions().select({ kind: 'person', id: ANN.entityId });
      await actions().removePerson(ANN);
      expect(repo.callsTo('deletePerson')[0].args).toEqual(['ann']);
      expect(state()).toMatchObject({
        persons: [],
        sel: null,
        notice: { text: 'Ann deleted.', bad: false },
      });
    });

    it('ignores a person that is not stored in Home Assistant, and a second write while busy', async () => {
      const yaml = makePersonRow({ personId: null, editable: false });
      const { repo, actions } = await load({ persons: [yaml, ANN] }, true);
      await actions().removePerson(yaml);
      expect(await actions().savePerson(yaml, { name: 'x' })).toBe(false);
      const release = repo.holdNext('createPerson');
      const adding = actions().addPerson('Bob', []);
      expect(await actions().addPerson('Cy', [])).toBe(false);
      release();
      await adding;
      expect(repo.callsTo('deletePerson')).toHaveLength(0);
      expect(repo.callsTo('createPerson')).toHaveLength(1);
    });
  });

  describe('screen state', () => {
    it('close forgets the selection and the edits; destroy does too without closing', async () => {
      const { state, actions } = await load({ zones: [GYM] }, true);
      state().show();
      actions().select({ kind: 'zone', id: GYM.entityId });
      actions().patchZone({ radius: 75 }, GYM);
      actions().destroy();
      expect(state()).toMatchObject({ open: true, ready: false, sel: null, work: null });
      state().close();
      expect(state().open).toBe(false);
    });

    it('notify shows a plain sentence, bad or not', async () => {
      const { state, actions } = await load();
      actions().notify('Hello');
      expect(state().notice).toEqual({ text: 'Hello', bad: false });
      actions().notify('Oops', true);
      expect(state().notice).toEqual({ text: 'Oops', bad: true });
    });
  });

  describe('probeLayer', () => {
    it('asks once per layer and remembers a working answer', async () => {
      const { repo, actions } = await load();
      const first = await actions().probeLayer('streets');
      await actions().probeLayer('streets');
      await actions().probeLayer('satellite');
      expect(first).toMatchObject({ ok: true, maxZoom: 19 });
      expect(repo.callsTo('probeLayer')).toHaveLength(2);
    });

    it('asks again after a failed answer', async () => {
      const { repo, actions } = await load();
      repo.layer = { ok: false, credit: '', maxZoom: 17, message: 'No pictures.' };
      await actions().probeLayer('satellite');
      await Promise.resolve(); // the failed answer is forgotten right after it settles
      await actions().probeLayer('satellite');
      expect(repo.callsTo('probeLayer')).toHaveLength(2);
    });
  });
});
