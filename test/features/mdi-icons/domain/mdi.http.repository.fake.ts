import { FakeBase } from '@test/support/fake-base';
import type {
  IMdiClient,
  MdiBatch,
} from '@/features/mdi-icons/domain/mdi.http.repository.interface';
import type { MdiIcon } from '@/features/mdi-icons/domain/mdi.utils';
import { makeMdiIcon } from './mdi-icon.fixture';

/**
 * An icon service with a fixed set of icons: a name it does not have is absent from the batch, like the real one. `off` makes it say downloads are switched off.
 * Guests get nothing and ask nothing, like the real client.
 */
export class FakeMdiClient extends FakeBase<keyof IMdiClient> implements IMdiClient {
  icons: Record<string, MdiIcon>;
  off = false;

  constructor(
    icons: Record<string, MdiIcon> = { lamp: makeMdiIcon(), door: makeMdiIcon({ width: 32 }) },
  ) {
    super();
    this.icons = icons;
  }

  async fetchBatch(names: readonly string[], guest: boolean): Promise<MdiBatch> {
    await this.enter('fetchBatch', [names, guest]);
    if (guest) return { icons: {}, off: false };
    if (this.off) return { icons: {}, off: true };
    return {
      icons: Object.fromEntries(
        names.flatMap((n) => (Object.hasOwn(this.icons, n) ? [[n, this.icons[n]]] : [])),
      ),
      off: false,
    };
  }

  async search(term: string, guest: boolean, signal?: AbortSignal): Promise<string[]> {
    await this.enter('search', [term, guest, signal]);
    return guest ? [] : Object.keys(this.icons).filter((n) => n.includes(term));
  }
}
