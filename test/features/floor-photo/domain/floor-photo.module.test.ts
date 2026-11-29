import 'reflect-metadata';
import { Container } from 'inversify';
import { describe, expect, it } from 'vitest';
import { FloorPhotoModule } from '@/features/floor-photo/domain/floor-photo.module';
import { FLOOR_PHOTO_TYPES } from '@/features/floor-photo/domain/floor-photo.types';

describe('FloorPhotoModule', () => {
  it('resolves every symbol with its collaborators', () => {
    const c = new Container({ defaultScope: 'Singleton' });
    c.load(FloorPhotoModule);
    for (const [name, symbol] of Object.entries(FLOOR_PHOTO_TYPES))
      expect(c.get(symbol), name).toBeTruthy();
  });
});
