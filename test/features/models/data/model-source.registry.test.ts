import { describe, expect, it } from 'vitest';
import { ModelSourceRegistry } from '@/features/models/data/model-source.registry';
import { MODEL_SOURCES } from '@/features/models/domain/model-source-info.utils';
import { FakeModelSource } from './model-source.fake';

const registry = () =>
  new ModelSourceRegistry([...MODEL_SOURCES].reverse().map((s) => new FakeModelSource(s.id, s.needsKey)));

describe('ModelSourceRegistry', () => {
  it('lists every source in chip order, however they were given', () => {
    expect(registry().all().map((s) => s.id)).toEqual(MODEL_SOURCES.map((s) => s.id));
  });

  it('finds one source by id and answers undefined for one that is not there', () => {
    expect(registry().get('nasa')?.id).toBe('nasa');
    expect(new ModelSourceRegistry([]).get('nasa')).toBeUndefined();
  });

  it('searches every source but "From a link" for all, and just the one for a chip', () => {
    const r = registry();
    const all = r.searchable('all').map((s) => s.id);
    expect(all).toHaveLength(MODEL_SOURCES.length - 1);
    expect(all).not.toContain('url');
    expect(r.searchable('khronos').map((s) => s.id)).toEqual(['khronos']);
  });

  it('does not let a caller reorder the registry', () => {
    const r = registry();
    r.all().reverse();
    expect(r.all()[0].id).toBe(MODEL_SOURCES[0].id);
  });
});
