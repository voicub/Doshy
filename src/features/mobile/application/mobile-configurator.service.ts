import { injectable } from 'inversify';
import type { IMobileConfigurator } from '@/features/mobile/domain/mobile-configurator.service.interface';
import { useMobileConfigUi } from './mobile-config-ui.store';

/** Opens the mobile dashboards configurator for other features. */
@injectable()
export class MobileConfigurator implements IMobileConfigurator {
  open(): void {
    useMobileConfigUi.getState().show();
  }
}
