import { useMediaUi } from '@/features/devices/application/media-ui.store';
import type { IMediaUiService } from '@/features/devices/domain/media-ui.service.interface';

/** The media panel for other features. A plain object, not a class: the React rules of hooks refuse a hook inside a class method. */
export const mediaUiService: IMediaUiService = {
  show: (focus) => useMediaUi.getState().show(focus),
  useOpen: () => useMediaUi((s) => s.open),
};
