import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RootState } from '@react-three/fiber';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { curtainRig, isWindowCurtain } from '@/features/appliances/domain/curtain.utils';
import { CURTAIN_EVENT, DEVICE_EVENT } from '@/features/devices/domain/service-actions.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Item } from '@/features/plans/domain/plan.model';
import { makeHaState } from '@test/features/devices/domain/ha-state.fixture';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

const toggle = vi.hoisted(() => vi.fn());
vi.mock('@/features/plans/application/plans.store', async () => {
  const { create } = await import('zustand');
  return { useStore: create(() => ({ plan: {}, states: {}, toggle })) };
});

/** A catalog kind drawn as a window curtain with a cover rig. */
const curtainKind = Object.keys(CATALOG).find(
  (k) => isWindowCurtain(k, CATALOG[k].cat) && curtainRig(CATALOG[k].parts),
);

async function load(items: Item[], states: Record<string, HAState> = {}) {
  vi.resetModules();
  const { useStore } = await import('@/features/plans/application/plans.store');
  useStore.setState({ plan: makePlan({ items }), states } as never, false);
  return import('@/features/walkthrough/presentation/walk-pick.utils');
}

describe('what a walker can do with a device', () => {
  const sent: CustomEvent[] = [];

  beforeEach(() => {
    sent.length = 0;
    toggle.mockClear();
    vi.stubGlobal('window', { dispatchEvent: (e: CustomEvent) => void sent.push(e) });
  });
  afterEach(() => vi.unstubAllGlobals());

  describe('describe', () => {
    it('names a linked light, says its state and that a click switches it', async () => {
      const { describe: aim } = await load(
        [makeItem({ id: 'a', kind: 'ektorp', entity: 'light.lamp' })],
        { 'light.lamp': makeHaState('light.lamp', 'on', { friendly_name: 'Reading lamp' }) },
      );

      expect(aim('a')).toEqual({ name: 'Reading lamp', state: 'on', action: 'switch' });
    });

    it('says the state in plain words', async () => {
      const { describe: aim } = await load(
        [makeItem({ id: 'a', kind: 'ektorp', entity: 'switch.heat' })],
        { 'switch.heat': makeHaState('switch.heat', 'turned_on_now') },
      );

      expect(aim('a')?.state).toBe('turned on now');
    });

    it('names any piece by its catalog label, linked or not, and offers nothing to do with an unlinked one', async () => {
      const { describe: aim } = await load([makeItem({ id: 'a', kind: 'ektorp' })]);

      expect(aim('a')).toEqual({ name: CATALOG.ektorp.label, state: '', action: 'none' });
    });

    it('opens the card of a linked sensor or a camera', async () => {
      const { describe: aim } = await load(
        [
          makeItem({ id: 's', kind: 'ektorp', entity: 'sensor.temp' }),
          makeItem({ id: 'c', kind: 'ektorp', entity: 'camera.door' }),
        ],
        {
          'sensor.temp': makeHaState('sensor.temp', '21'),
          'camera.door': makeHaState('camera.door', 'idle'),
        },
      );

      expect(aim('s')?.action).toBe('open');
      expect(aim('c')?.action).toBe('open');
    });

    it('knows nothing of a piece that is not on the plan', async () => {
      const { describe: aim } = await load([]);

      expect(aim('ghost')).toBeNull();
    });

    it('shows a guest the name only', async () => {
      vi.stubGlobal('location', { pathname: '/view/abcdefghijklmnopqrstuv' });
      const { describe: aim } = await load(
        [makeItem({ id: 'a', kind: 'ektorp', entity: 'light.lamp' })],
        { 'light.lamp': makeHaState('light.lamp', 'on', { friendly_name: 'Lamp' }) },
      );

      expect(aim('a')).toEqual({ name: 'Lamp', state: '', action: 'none' });
    });
  });

  describe('actOn', () => {
    it('switches a light through the plan store, the same action a tap in the isometric view does', async () => {
      const { actOn } = await load([makeItem({ id: 'a', kind: 'ektorp', entity: 'light.lamp' })], {
        'light.lamp': makeHaState('light.lamp', 'off'),
      });

      expect(actOn('a', 10, 20)).toBe(true);

      expect(toggle).toHaveBeenCalledWith('light.lamp');
      expect(sent).toEqual([]);
    });

    it('asks the shell to open the device card of a sensor at the pointer', async () => {
      const { actOn } = await load([makeItem({ id: 's', kind: 'ektorp', entity: 'sensor.temp' })], {
        'sensor.temp': makeHaState('sensor.temp', '21'),
      });

      expect(actOn('s', 10, 20)).toBe(true);

      expect(toggle).not.toHaveBeenCalled();
      expect(sent.map((e) => [e.type, e.detail])).toEqual([
        [DEVICE_EVENT, { entity: 'sensor.temp', x: 10, y: 20 }],
      ]);
    });

    it('does nothing to a piece with no link', async () => {
      const { actOn } = await load([makeItem({ id: 'a', kind: 'ektorp' })]);

      expect(actOn('a', 0, 0)).toBe(false);

      expect(toggle).not.toHaveBeenCalled();
      expect(sent).toEqual([]);
    });

    it('does nothing for a guest: no write, no card', async () => {
      vi.stubGlobal('location', { pathname: '/view/abcdefghijklmnopqrstuv' });
      const { actOn } = await load([makeItem({ id: 'a', kind: 'ektorp', entity: 'light.lamp' })], {
        'light.lamp': makeHaState('light.lamp', 'off'),
      });

      expect(actOn('a', 0, 0)).toBe(false);

      expect(toggle).not.toHaveBeenCalled();
      expect(sent).toEqual([]);
    });

    it.skipIf(!curtainKind)(
      'opens the curtain card of a window curtain that has a cover',
      async () => {
        const { actOn } = await load(
          [makeItem({ id: 'k', kind: curtainKind ?? '', entity: 'cover.window' })],
          { 'cover.window': makeHaState('cover.window', 'open') },
        );

        expect(actOn('k', 5, 6)).toBe(true);

        expect(toggle).not.toHaveBeenCalled();
        expect(sent.map((e) => [e.type, e.detail])).toEqual([
          [CURTAIN_EVENT, { itemId: 'k', x: 5, y: 6 }],
        ]);
      },
    );
  });

  describe('the picker', () => {
    /** A scene with the camera at the origin looking down -z, a piece at z = -3 and (optionally) a wall at z = -1.5. */
    function scene(opts: { wall?: boolean; hidden?: boolean; pieceZ?: number } = {}) {
      const root = new Scene();
      const piece = new Group();
      piece.name = 'item:a';
      piece.visible = !opts.hidden;
      const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
      piece.add(mesh);
      piece.position.set(0, 0, opts.pieceZ ?? -3);
      root.add(piece);
      if (opts.wall) {
        const wall = new Group();
        wall.name = 'wall:w';
        wall.add(new Mesh(new BoxGeometry(4, 4, 0.1), new MeshBasicMaterial()));
        wall.position.set(0, 0, -1.5);
        root.add(wall);
      }
      const camera = new PerspectiveCamera(70, 1, 0.05, 50);
      root.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      return {
        get: () =>
          ({ scene: root, camera, internal: { interaction: [mesh] } }) as unknown as RootState,
      };
    }

    it('finds the piece under the crosshair, with its distance', async () => {
      const { createPicker } = await load([makeItem({ id: 'a', kind: 'ektorp' })]);
      const picker = createPicker(scene().get, () => 'L0');
      picker.refresh();

      const hit = picker.at(0, 0, 9);

      expect(hit?.id).toBe('a');
      expect(hit?.distance).toBeCloseTo(2.5);
    });

    it('does not reach a piece farther than the reach', async () => {
      const { createPicker } = await load([makeItem({ id: 'a', kind: 'ektorp' })]);
      const picker = createPicker(scene().get, () => 'L0');
      picker.refresh();

      expect(picker.at(0, 0, 2)).toBeNull();
    });

    it('does not reach a piece behind a wall', async () => {
      const { createPicker } = await load([makeItem({ id: 'a', kind: 'ektorp' })]);
      const picker = createPicker(scene({ wall: true }).get, () => 'L0');
      picker.refresh();

      expect(picker.at(0, 0, 9)).toBeNull();
    });

    it('does not count a piece of a hidden storey, or of another storey than the one walked', async () => {
      const { createPicker } = await load([makeItem({ id: 'a', kind: 'ektorp' })]);
      const hidden = createPicker(scene({ hidden: true }).get, () => 'L0');
      hidden.refresh();
      const other = createPicker(scene().get, () => 'L1');
      other.refresh();

      expect(hidden.at(0, 0, 9)).toBeNull();
      expect(other.at(0, 0, 9)).toBeNull();
    });
  });
});
