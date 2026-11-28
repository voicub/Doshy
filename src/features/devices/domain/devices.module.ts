import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { createCameraSnapshotsService } from '@/features/devices/application/camera-snapshots.service';
import { DeviceActionsService } from '@/features/devices/application/device-actions.service';
import { mediaUiService } from '@/features/devices/application/media-ui.service';
import { CameraHttpRepository } from '@/features/devices/data/camera.http.repository';
import { EverythingHttpRepository } from '@/features/devices/data/everything.http.repository';
import { HaStatesHttpRepository } from '@/features/devices/data/ha-states.http.repository';
import { RecentEntitiesLocalRepository } from '@/features/devices/data/recent-entities.local.repository';
import type { ICameraRepository } from '@/features/devices/domain/camera.repository.interface';
import type { ICameraSnapshotsService } from '@/features/devices/domain/camera-snapshots.service.interface';
import type { IDeviceActionsService } from '@/features/devices/domain/device-actions.service.interface';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IEverythingRepository } from '@/features/devices/domain/everything.repository.interface';
import type { IHaStatesRepository } from '@/features/devices/domain/ha-states.repository.interface';
import type { IMediaUiService } from '@/features/devices/domain/media-ui.service.interface';
import type { IRecentEntitiesRepository } from '@/features/devices/domain/recent-entities.repository.interface';

export const DevicesModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IHaStatesRepository>(DEVICES_TYPES.StatesRepository).to(HaStatesHttpRepository);
  options.bind<IDeviceActionsService>(DEVICES_TYPES.ActionsService).to(DeviceActionsService);
  options.bind<ICameraRepository>(DEVICES_TYPES.CameraRepository).to(CameraHttpRepository);
  options
    .bind<ICameraSnapshotsService>(DEVICES_TYPES.CameraSnapshotsService)
    .toDynamicValue((context) =>
      createCameraSnapshotsService(context.get<ICameraRepository>(DEVICES_TYPES.CameraRepository)),
    );
  options
    .bind<IRecentEntitiesRepository>(DEVICES_TYPES.RecentEntitiesRepository)
    .to(RecentEntitiesLocalRepository);
  options.bind<IMediaUiService>(DEVICES_TYPES.MediaUiService).toConstantValue(mediaUiService);
  options
    .bind<IEverythingRepository>(DEVICES_TYPES.EverythingRepository)
    .to(EverythingHttpRepository);
});
