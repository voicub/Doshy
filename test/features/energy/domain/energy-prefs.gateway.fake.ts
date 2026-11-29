import { FakeBase } from '@test/support/fake-base';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { IEnergyPrefsGateway } from '@/features/energy/domain/energy-prefs.gateway.interface';
import type { EnergyGuess } from '@/features/energy/domain/energy-prefs.utils';

/** Home Assistant's Energy setup per home id; a home that was never set up answers an empty setup. */
export class FakeEnergyPrefsGateway
  extends FakeBase<keyof IEnergyPrefsGateway>
  implements IEnergyPrefsGateway
{
  private readonly setups = new Map<string, EnergyGuess>();

  setSetup(homeId: string, guess: EnergyGuess): this {
    this.setups.set(homeId, guess);
    return this;
  }

  async read(home: HaHome): Promise<EnergyGuess> {
    await this.enter('read', [home]);
    return this.setups.get(home.id) ?? {};
  }
}
