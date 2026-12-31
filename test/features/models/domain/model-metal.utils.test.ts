import assert from 'node:assert/strict';
import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { BASIC_METAL_CAP, settleMetal } from '@/features/models/domain/model-metal.utils';

const model = (metalness: number) => {
  const mat = new MeshStandardMaterial({ metalness });
  const root = new Group().add(new Mesh(new BoxGeometry(), mat));
  return { root, mat };
};

describe('settleMetal', () => {
  it('caps a metal at the basic level and gives it back at the others', () => {
    const { root, mat } = model(1);
    assert.equal(settleMetal(root, 'cap'), 1);
    assert.equal(mat.metalness, BASIC_METAL_CAP);
    assert.equal(settleMetal(root, 'cap'), 0, 'idempotent');
    assert.equal(settleMetal(root, 'gain'), 1);
    assert.equal(mat.metalness, 1);
    assert.equal(settleMetal(root, 'gain'), 0);
  });
  it('gives metal and panes the specular gain above basic and takes it away at basic', () => {
    const { root, mat } = model(1);
    settleMetal(root, 'gain');
    expect(mat.defines?.SPEC_ENV_GAIN).toBe('2.20');
    expect(settleMetal(root, 'gain')).toBe(0);
    settleMetal(root, 'cap');
    expect(mat.defines?.SPEC_ENV_GAIN).toBeUndefined();
    const glass = new MeshStandardMaterial({ roughness: 0.05, transparent: true, opacity: 0.3 });
    settleMetal(new Group().add(new Mesh(new BoxGeometry(), glass)), 'gain');
    expect(glass.defines?.SPEC_ENV_GAIN).toBe('2.20');
  });
  it('plain leaves a model as its file says and undoes the other modes', () => {
    const { root, mat } = model(1);
    settleMetal(root, 'cap');
    expect(settleMetal(root, 'plain')).toBe(1);
    expect(mat.metalness).toBe(1);
    expect(mat.defines?.SPEC_ENV_GAIN).toBeUndefined();
    settleMetal(root, 'gain');
    settleMetal(root, 'plain');
    expect(mat.defines?.SPEC_ENV_GAIN).toBeUndefined();
  });
  it('leaves a dielectric and a material without metalness alone', () => {
    const { root, mat } = model(0.2);
    assert.equal(settleMetal(root, 'cap'), 0);
    assert.equal(mat.metalness, 0.2);
    const plain = new Group().add(new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
    assert.equal(settleMetal(plain, 'cap'), 0);
  });
});
