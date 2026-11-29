import { FakeBase } from '@test/support/fake-base';
import type { IEnergyPrefsRepository } from '@/features/energy/domain/energy-prefs.repository.interface';
import type { EnergySources } from '@/features/energy/domain/energy.utils';

export class FakeEnergyPrefsRepository
  extends FakeBase<keyof IEnergyPrefsRepository>
  implements IEnergyPrefsRepository
{
  answer: EnergySources | null = null;

  async guess(): Promise<EnergySources | null> {
    await this.enter('guess', []);
    return this.answer;
  }
}
