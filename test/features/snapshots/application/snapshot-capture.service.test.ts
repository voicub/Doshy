import type { RootState } from '@react-three/fiber';
import { afterEach, describe, expect, it } from 'vitest';
import { sceneBridge } from '@/features/snapshots/application/scene-bridge.runtime';
import {
  liveScene,
  readGlLimits,
  viewSize,
} from '@/features/snapshots/application/snapshot-capture.service';

type GlStub = {
  domElement: { isConnected: boolean };
  getContext: () => {
    MAX_VIEWPORT_DIMS: number;
    MAX_TEXTURE_SIZE: number;
    MAX_RENDERBUFFER_SIZE: number;
    getParameter: (p: number) => unknown;
  };
};

/** Just the parts of the canvas state the picture code reads. */
const stateOf = (
  over: {
    connected?: boolean;
    params?: Record<number, unknown>;
    size?: { width: number; height: number };
  } = {},
): RootState => {
  const params: Record<number, unknown> = {
    1: 4096,
    2: 8192,
    3: new Int32Array([16384, 8192]),
    ...over.params,
  };
  const gl: GlStub = {
    domElement: { isConnected: over.connected ?? true },
    getContext: () => ({
      MAX_VIEWPORT_DIMS: 3,
      MAX_TEXTURE_SIZE: 1,
      MAX_RENDERBUFFER_SIZE: 2,
      getParameter: (p) => params[p],
    }),
  };
  return { gl, size: over.size ?? { width: 800, height: 600 } } as unknown as RootState;
};

afterEach(() => {
  sceneBridge.get = null;
  sceneBridge.onFrame = null;
});

describe('liveScene', () => {
  it('says in plain words that the 3D view is not ready when no canvas is mounted', () => {
    expect(() => liveScene()).toThrow('The 3D view is not ready');
  });

  it('says the same for a canvas that left the page', () => {
    const state = stateOf({ connected: false });
    sceneBridge.get = () => state;
    expect(() => liveScene()).toThrow('The 3D view is not ready');
  });

  it('hands out the state of the mounted canvas', () => {
    const state = stateOf();
    sceneBridge.get = () => state;
    expect(liveScene()).toBe(state);
  });
});

describe('readGlLimits', () => {
  it('reads what the graphics chip allows', () => {
    expect(readGlLimits(stateOf())).toEqual({
      maxTexture: 4096,
      maxRenderbuffer: 8192,
      maxViewport: [16384, 8192],
    });
  });

  it('reads a limit the chip did not give as 0 so the safe minimum applies', () => {
    const limits = readGlLimits(stateOf({ params: { 1: null, 2: Number.NaN, 3: [1, 2] } }));
    expect(limits).toEqual({ maxTexture: 0, maxRenderbuffer: 0, maxViewport: [0, 0] });
  });
});

describe('viewSize', () => {
  it('is the size of the view in CSS pixels', () => {
    expect(viewSize(stateOf({ size: { width: 1280, height: 720 } }))).toEqual({
      width: 1280,
      height: 720,
    });
  });
});
