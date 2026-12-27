import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MeshStandardMaterial, type Texture } from 'three';

type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
const widthOf = (t: Texture | undefined) => (t?.image as { width: number } | undefined)?.width;

// the quality store reads the screen at import: stand in for it. The texture queue runs on window timers: give the module a window and a clock the test steps
vi.mock('@/core/lib/quality.store', () => ({
  useQuality: { getState: () => ({ tier: 'eco' }), subscribe: () => () => undefined },
  knobsOf: () => ({ textureSize: 32 }),
}));

async function load() {
  vi.resetModules();
  vi.stubGlobal('window', globalThis);
  return import('@/features/scene3d/domain/pbr.utils');
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('pbrTexture', () => {
  it('hands out neutral placeholders at once and fills them in with the real tile later', async () => {
    const { pbrTexture } = await load();
    const t = pbrTexture('brick', 32);
    expect(widthOf(t.map)).toBe(2);
    await vi.runAllTimersAsync();
    expect(widthOf(t.map)).toBe(32);
    expect(widthOf(t.roughnessMap)).toBe(32);
    expect(t.normalMap).toBeUndefined();
  });

  it('returns the same textures for the same kind, size and options', async () => {
    const { pbrTexture } = await load();
    expect(pbrTexture('brick', 32).map).toBe(pbrTexture('brick', 32).map);
    expect(pbrTexture('brick', 64).map).not.toBe(pbrTexture('brick', 32).map);
    expect(pbrTexture('tile', 32).map).not.toBe(pbrTexture('brick', 32).map);
  });

  it('never draws a fine-noise kind larger than 512 px', async () => {
    const { pbrTexture } = await load();
    const big = pbrTexture('plaster', 2048);
    expect(pbrTexture('plaster', 512).map).toBe(big.map);
  });

  it('upgrades a cached entry with a normal map when one is asked for later', async () => {
    const { pbrTexture } = await load();
    const plain = pbrTexture('brick', 32);
    const upgraded = pbrTexture('brick', 32, { normal: true });
    expect(upgraded.map).toBe(plain.map);
    expect(upgraded.normalMap).toBeDefined();
    await vi.runAllTimersAsync();
    expect(widthOf(upgraded.normalMap)).toBe(32);
  });
});

describe('applyWorldUV', () => {
  const compile = (m: MeshStandardMaterial) => {
    const shader = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <uv_vertex>\n#include <batching_vertex>',
    } as unknown as Shader;
    m.onBeforeCompile(shader, null as never);
    return shader;
  };

  it('maps the textures in metres: the tile size and the space go to the shader', async () => {
    const { applyWorldUV } = await load();
    const m = new MeshStandardMaterial();
    applyWorldUV(m, 1.5, { space: 'world' });
    const shader = compile(m);
    expect(shader.uniforms.pbrTile.value).toBe(1.5);
    expect(shader.uniforms.pbrWorld.value).toBe(1);
    expect(shader.vertexShader).toContain('attribute vec4 pbrP');
    expect(shader.vertexShader).toContain('vMapUv = pbrUv');
    // mapped after the batch's own matrix is known, and from that matrix when a BatchedMesh draws the part
    expect(shader.vertexShader.indexOf('#include <batching_vertex>')).toBeLessThan(
      shader.vertexShader.indexOf('vMapUv = pbrUv'),
    );
    expect(shader.vertexShader).toContain('modelMatrix * batchingMatrix');
  });

  it('maps from the part own axes by default and shares one program for every such material', async () => {
    const { applyWorldUV } = await load();
    const a = new MeshStandardMaterial();
    const b = new MeshStandardMaterial();
    applyWorldUV(a, 1);
    applyWorldUV(b, 2);
    expect(compile(a).uniforms.pbrWorld.value).toBe(0);
    expect(a.customProgramCacheKey()).toBe(b.customProgramCacheKey());
  });
});
