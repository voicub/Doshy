import { describe, expect, it } from 'vitest';
import {
  looksLikeModel,
  partOfKind,
  resourceProblem,
} from '@/features/backup/domain/backup-resources.utils';
import { glb } from './backup-zip.harness';

const row = (over = {}) => ({
  id: 'm_a',
  kind: 'model',
  name: 'a',
  mime: 'model/gltf-binary',
  hash: 'a'.repeat(64),
  size: 40,
  meta: {},
  createdAt: 1,
  ...over,
});

describe('resource checks', () => {
  it('groups kinds into parts and rejects unknown kinds', () => {
    expect(partOfKind('piece')).toBe('pieces');
    expect(partOfKind('hdri')).toBe('pictures');
    expect(partOfKind('floor-photo')).toBe('pictures');
    expect(partOfKind('mystery')).toBeNull();
  });

  it('accepts a glTF binary and refuses other bytes under a model kind', () => {
    expect(resourceProblem(row(), 40, glb())).toBeNull();
    expect(resourceProblem(row(), 40, Buffer.from('PK\u0003\u0004'))).toMatch(/not a 3D model/);
    expect(looksLikeModel(Buffer.from('  {"asset"'), 'model/gltf+json')).toBe(true);
    expect(looksLikeModel(Buffer.from('{"asset"'), 'model/gltf-binary')).toBe(false);
  });

  it('refuses a type that is wrong for its kind, an unknown kind, an empty file and one over 25 MB', () => {
    expect(resourceProblem(row({ mime: 'text/html' }), 40, glb())).toMatch(/not accepted/);
    expect(resourceProblem(row({ kind: 'x' }), 40, glb())).toMatch(/does not know/);
    expect(resourceProblem(row(), 0, glb())).toMatch(/empty/);
    expect(resourceProblem(row(), 26 * 1024 * 1024, glb())).toMatch(/25 MB/);
  });
});
