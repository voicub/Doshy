import { FakeBase } from '@test/support/fake-base';
import type { IMdiIconifyGateway } from '@/features/mdi-icons/domain/mdi-iconify.gateway.interface';
import type { MdiIcon } from '@/features/mdi-icons/domain/mdi.utils';
import { makeMdiIcon } from './mdi-icon.fixture';

/**
 * An Iconify with a fixed set of icons: a name it does not have is absent from the answer, like the real one; the search finds the names
 * that contain the word, best (shortest) first.
 */
export class FakeMdiIconifyGateway
  extends FakeBase<keyof IMdiIconifyGateway>
  implements IMdiIconifyGateway
{
  icons: Record<string, MdiIcon>;

  constructor(
    icons: Record<string, MdiIcon> = { lamp: makeMdiIcon(), 'desk-lamp': makeMdiIcon() },
  ) {
    super();
    this.icons = icons;
  }

  async get(names: readonly string[]): Promise<Record<string, MdiIcon>> {
    await this.enter('get', [names]);
    return Object.fromEntries(
      names.flatMap((n) => (Object.hasOwn(this.icons, n) ? [[n, this.icons[n]]] : [])),
    );
  }

  async search(term: string, max: number): Promise<string[]> {
    await this.enter('search', [term, max]);
    return Object.keys(this.icons)
      .filter((n) => n.includes(term))
      .sort((a, b) => a.length - b.length)
      .slice(0, max);
  }
}
