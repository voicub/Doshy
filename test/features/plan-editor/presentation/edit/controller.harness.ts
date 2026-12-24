import type { RootState } from '@react-three/fiber';
import { Group, OrthographicCamera, Raycaster } from 'three';
import { vi } from 'vitest';
import type { Ctx } from '@/features/plan-editor/presentation/edit/controller-ctx.utils';

/**
 * A Controller context on a real orthographic top-down camera: 100 px per metre, the 1000 x 1000 px canvas centred on the plan origin, plan x to the
 * right and plan y (world z) downwards. `at(x, y)` is the client position of a plan point, so a test reads like the user's pointer.
 */
const SIZE = 1000;
const PX_PER_M = 100;

export const at = (x: number, y: number) => ({
  clientX: SIZE / 2 + x * PX_PER_M,
  clientY: SIZE / 2 + y * PX_PER_M,
});

export type Keys = { shiftKey?: boolean; altKey?: boolean };

/** The part of a PointerEvent the controller reads. */
export function pointer(
  x: number,
  y: number,
  keys: Keys = {},
  extra: Partial<PointerEvent> = {},
): PointerEvent {
  return {
    ...at(x, y),
    shiftKey: false,
    altKey: false,
    button: 0,
    buttons: 1,
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true,
    ...keys,
    ...extra,
  } as PointerEvent;
}

/** The canvas element: only what the controller touches. */
export type Element = {
  getBoundingClientRect: () => { left: number; top: number; width: number; height: number };
  style: { cursor: string };
  setPointerCapture: (id: number) => void;
  releasePointerCapture: (id: number) => void;
};

export function makeCtx(
  furniture = true,
  controls: { enabled: boolean } | null = null,
): Ctx & { el: HTMLElement & Element } {
  const camera = new OrthographicCamera(-SIZE / 2, SIZE / 2, SIZE / 2, -SIZE / 2, 0.1, 100);
  camera.position.set(0, 10, 0);
  camera.up.set(0, 0, -1); // screen up is plan north (-y)
  camera.lookAt(0, 0, 0);
  camera.zoom = PX_PER_M;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  const el: Element = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: SIZE, height: SIZE }),
    style: { cursor: '' },
    setPointerCapture: () => undefined,
    releasePointerCapture: () => undefined,
  };
  const caster = new Raycaster();
  const state = { camera, controls };
  return {
    el: el as unknown as HTMLElement & Element,
    get: () => state as unknown as RootState,
    proxies: { current: new Group() },
    furniture,
    caster,
    rayObj: { o: caster.ray.origin, d: caster.ray.direction },
    active: null,
    press: null,
    pending: null,
    cycle: null,
    lp: null,
    tipTimer: 0,
    downAlt: false,
    raf: 0,
    ptr: { clientX: 0, clientY: 0, pointerType: 'mouse', inside: false },
    hoverRaf: 0,
    sticky: false,
    marquee: null,
  };
}

/** The globals the controller code reaches for (the node test environment has no window): frames run at once, a finger is not the main input. */
export function stubBrowser(coarse = false) {
  vi.stubGlobal('window', {
    setTimeout: (...a: Parameters<typeof setTimeout>) => setTimeout(...a),
    matchMedia: (q: string) => ({ matches: coarse && q === '(pointer: coarse)' }),
  });
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    fn(0);
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
}
