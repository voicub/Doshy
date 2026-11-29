import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import '@/features/plans/domain/plans.module';
import { createCameraSnapshotsService } from '@/features/devices/application/camera-snapshots.service';
import { DeviceActionsService } from '@/features/devices/application/device-actions.service';
import { mediaUiService } from '@/features/devices/application/media-ui.service';
import { CameraHttpRepository } from '@/features/devices/data/camera.http.repository';
import { EverythingHttpRepository } from '@/features/devices/data/everything.http.repository';
import { HaAreasHttpRepository } from '@/features/devices/data/ha-areas.http.repository';
import { HaStatesHttpRepository } from '@/features/devices/data/ha-states.http.repository';
import { RecentEntitiesLocalRepository } from '@/features/devices/data/recent-entities.local.repository';
import type { ICameraRepository } from './camera.repository.interface';
import type { ICameraSnapshotsService } from './camera-snapshots.service.interface';
import type { IDeviceActionsService } from './device-actions.service.interface';
import { DEVICES_TYPES } from './devices.types';
import type { IEverythingRepository } from './everything.repository.interface';
import type { IHaAreasClient } from './ha-areas.http.repository.interface';
import type { IHaStatesRepository } from './ha-states.repository.interface';
import type { IMediaUiService } from './media-ui.service.interface';
import type { IRecentEntitiesRepository } from './recent-entities.repository.interface';

export const DevicesModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IHaStatesRepository>(DEVICES_TYPES.StatesRepository).to(HaStatesHttpRepository);
  options.bind<IHaAreasClient>(DEVICES_TYPES.AreasClient).to(HaAreasHttpRepository);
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
registerModule(DevicesModule);
