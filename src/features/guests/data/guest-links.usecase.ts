import { inject, injectable } from 'inversify';
import type { DbScope } from '@/core/services/db/database.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import { parseDashboardId } from '@/features/plans/domain/dashboard-input.utils';
import { linkInfo, type GuestLinkInfo } from '@/features/guests/domain/guest-link.model';
import { parseNewLink } from '@/features/guests/domain/guest-link-input.utils';
import { EXPIRY_CHOICES } from '@/features/guests/domain/guest-links.constants';
import type { IGuestLinksRepository } from '@/features/guests/domain/guest-links.repository.interface';
import type { IGuestLinksUseCase } from '@/features/guests/domain/guest-links.usecase.interface';
import type { IGuestSecretsService } from '@/features/guests/domain/guest-secrets.service.interface';
import { GUESTS_TYPES } from '@/features/guests/domain/guests.types';

/** Checks what the owner's request carries, makes the secrets and asks the repository: the routes of /api/db/guest-links only read the request and shape the reply. */
@injectable()
export class GuestLinksUseCase implements IGuestLinksUseCase {
  constructor(
    @inject(GUESTS_TYPES.LinksRepository) private readonly links: IGuestLinksRepository,
    @inject(GUESTS_TYPES.SecretsService) private readonly secrets: IGuestSecretsService,
  ) {}

  list(scope: DbScope, dashboard: string, now = Date.now()): GuestLinkInfo[] {
    return this.links.list(scope, parseDashboardId(dashboard)).map((l) => linkInfo(l, now));
  }

  async create(
    scope: DbScope,
    body: unknown,
    now = Date.now(),
  ): Promise<{ link: GuestLinkInfo; token: string }> {
    const input = parseNewLink(body);
    const pin = input.pin ? await this.secrets.hashPin(input.pin) : null; // slow on purpose, so before the transaction takes the write lock
    const token = this.secrets.newToken();
    const ttl = EXPIRY_CHOICES[input.expires];
    const link = this.links.create(scope, {
      id: this.secrets.newLinkId(),
      dashboardId: input.dashboardId,
      tokenHash: this.secrets.hashToken(token),
      pinHash: pin?.hash ?? null,
      pinSalt: pin?.salt ?? null,
      createdAt: now,
      expiresAt: ttl === null ? null : now + ttl,
      label: input.label,
      live: input.live,
      location: input.location,
    });
    return { link: linkInfo(link, now), token };
  }

  revoke(scope: DbScope, id: string): void {
    if (!this.links.revoke(scope, id))
      throw new HttpError(404, 'not_found', 'That link is not here (any more).');
  }
}
