import { injectable } from 'inversify';
import { fetchResourceFile } from '@/core/services/db/db-resources.utils';
import { fetchGuestModel } from '@/lib/guestApi';
import { guestTokenOf, onGuestPage } from '@/lib/guestMode';
import type { IMaterialFileRepository, MaterialFile } from '@/features/scene3d/domain/material-file.repository.interface';

/** From this server's database, or on the guest page (/view/<token>) from the link's own route, which serves the materials the shared plan wears. */
@injectable()
export class MaterialFileHttpRepository implements IMaterialFileRepository {
  async read(id: string): Promise<MaterialFile | null> {
    if (!onGuestPage()) return fetchResourceFile(id);
    const token = guestTokenOf(location.pathname);
    return token ? ((await fetchGuestModel(token, id)) ?? null) : null;
  }
}
