import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container';
import '@/features/devices/domain/devices.module';
import { CameraHttpRepository } from '@/features/devices/data/camera.http.repository';
import { EverythingHttpRepository } from '@/features/devices/data/everything.http.repository';
import { HaStatesHttpRepository } from '@/features/devices/data/ha-states.http.repository';
import { RecentEntitiesLocalRepository } from '@/features/devices/data/recent-entities.local.repository';
import { DeviceActionsService } from '@/features/devices/application/device-actions.service';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { ICameraSnapshotsService } from '@/features/devices/domain/camera-snapshots.service.interface';
import type { IMediaUiService } from '@/features/devices/domain/media-ui.service.interface';

describe('browser container, devices', () => {
  it.each([
    ['StatesRepository', DEVICES_TYPES.StatesRepository, HaStatesHttpRepository],
    ['ActionsService', DEVICES_TYPES.ActionsService, DeviceActionsService],
    ['CameraRepository', DEVICES_TYPES.CameraRepository, CameraHttpRepository],
    [
      'RecentEntitiesRepository',
      DEVICES_TYPES.RecentEntitiesRepository,
      RecentEntitiesLocalRepository,
    ],
    ['EverythingRepository', DEVICES_TYPES.EverythingRepository, EverythingHttpRepository],
  ])('resolves %s to its class, always the same instance', (_name, symbol, Impl) => {
    const first = getInjection(symbol);
    expect(first).toBeInstanceOf(Impl);
    expect(getInjection(symbol)).toBe(first);
  });

  it('resolves the camera snapshots service', () => {
    const service = getInjection<ICameraSnapshotsService>(DEVICES_TYPES.CameraSnapshotsService);
    expect(typeof service.useSnapshot).toBe('function');
    expect(getInjection(DEVICES_TYPES.CameraSnapshotsService)).toBe(service);
  });

  it('resolves the media ui service', () => {
    const service = getInjection<IMediaUiService>(DEVICES_TYPES.MediaUiService);
    expect(typeof service.show).toBe('function');
    expect(typeof service.useOpen).toBe('function');
    expect(getInjection(DEVICES_TYPES.MediaUiService)).toBe(service);
  });
});
