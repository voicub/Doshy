import { describe, expect, it, vi } from 'vitest';
import { CustomCatalogRepository } from '@/features/catalog/data/custom-catalog.repository';

const dbStorage = vi.hoisted(() => vi.fn());
vi.mock('@/core/services/db/db-storage.utils', () => ({ dbStorage }));

describe('CustomCatalogRepository', () => {
  it('keeps the pieces as the "pieces" document named housey-custom, version 1, through the sync storage', () => {
    const storage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined, bind: () => undefined };
    dbStorage.mockReturnValue(storage);
    const repository = new CustomCatalogRepository();
    expect(repository.storage()).toBe(storage);
    expect(dbStorage).toHaveBeenCalledWith('housey-custom', 'pieces', 1);
    expect([repository.name, repository.version]).toEqual(['housey-custom', 1]);
  });
});
