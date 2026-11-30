import { inject, injectable } from 'inversify';
import { fetchResourceFile } from '@/core/services/db/db-resources.utils';
import type { IGuestApiClient } from '@/features/guests/domain/guest-api.http.repository.interface';
import { GUESTS_TYPES } from '@/features/guests/domain/guests.types';
import { guestTokenOf, onGuestPage } from '@/core/lib/guest-mode.utils';
import { appPathname } from '@/core/utils/base-path.utils';
import type { IMaterialFileRepository, MaterialFile } from '@/features/scene3d/domain/material-file.repository.interface';

/** From this server's database, or on the guest page (/view/<token>) from the link's own route, which serves the materials the shared plan wears. */
@injectable()
export class MaterialFileHttpRepository implements IMaterialFileRepository {
  constructor(@inject(GUESTS_TYPES.ApiClient) private readonly guests: IGuestApiClient) {}

  async read(id: string): Promise<MaterialFile | null> {
    if (!onGuestPage()) return fetchResourceFile(id);
    const token = guestTokenOf(appPathname());
    return token ? ((await this.guests.fetchModel(token, id)) ?? null) : null;
  }
}
