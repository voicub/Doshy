import { FakeBase } from '@test/support/fake-base';
import { OvertureError } from '@/features/site/domain/site-overture.errors';
import type { ISiteOvertureGateway } from '@/features/site/domain/site-overture.gateway.interface';
import type { OvertureRelease } from '@/features/site/domain/site-overture.model';

/** Overture Maps in memory: a release (or none: the catalogue is down) and an archive that answers byte ranges. */
export class FakeSiteOvertureGateway
  extends FakeBase<keyof ISiteOvertureGateway>
  implements ISiteOvertureGateway
{
  release: OvertureRelease | undefined;
  archive: Uint8Array | undefined;

  constructor(release?: OvertureRelease, archive?: Uint8Array) {
    super();
    this.release = release;
    this.archive = archive;
  }

  async discoverRelease(): Promise<OvertureRelease> {
    await this.enter('discoverRelease', []);
    if (!this.release)
      throw new OvertureError(502, 'Overture Maps did not name a current release.');
    return this.release;
  }

  async readRange(url: string, offset: number, length: number): Promise<Uint8Array> {
    await this.enter('readRange', [url, offset, length]);
    if (!this.archive) throw new OvertureError(502, 'Overture Maps did not answer.');
    return this.archive.slice(offset, offset + length);
  }
}
