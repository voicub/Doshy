// The guest side of the server: what a person holding a guest link may ask for. The database, the clock and the limits are passed in, so tests call it without Next;
// src/app/api/guest/** only picks the scope and shapes the reply (guest-http.service.ts).
//
// A link that does not exist, was revoked, has expired or belongs to a deleted plan answers the same 404, so an address cannot be probed for which of those it is.
// Nothing here reads or changes anything but its own link.
import { inject, injectable } from 'inversify';
import type { DbScope } from '@/core/services/db/database.service.interface';
import { cleanText } from '@/core/services/db/text.utils';
import { isRecord } from '@/core/utils/guards.utils';
import { ttlCache, type TtlCache } from '@/core/utils/ttl-cache.utils';
import { cleanPiece, type CustomPiece } from '@/features/catalog/domain/custom-catalog.utils';
import { cookieValue, sessionCookie } from '@/features/guests/domain/guest-cookie.utils';
import { GuestError, guestNotFound } from '@/features/guests/domain/guest.errors';
import type {
  GuestCaller,
  GuestFile,
  IGuestAccessUseCase,
} from '@/features/guests/domain/guest-access.usecase.interface';
import { isExpired, type GuestLink } from '@/features/guests/domain/guest-link.model';
import {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  TOKEN_RE,
} from '@/features/guests/domain/guest-links.constants';
import type { IGuestLinksRepository } from '@/features/guests/domain/guest-links.repository.interface';
import type { IGuestLimitsService } from '@/features/guests/domain/guest-limits.service.interface';
import type { GuestLimits } from '@/features/guests/domain/guest-limits.utils';
import { guestPlan, guestStates, type GuestState } from '@/features/guests/domain/guest-plan.utils';
import type { IGuestSecretsService } from '@/features/guests/domain/guest-secrets.service.interface';
import type { IGuestSharedPlanRepository } from '@/features/guests/domain/guest-shared-plan.repository.interface';
import type { IGuestStatesGateway } from '@/features/guests/domain/guest-states.gateway.interface';
import { GUESTS_TYPES } from '@/features/guests/domain/guests.types';
import type { IResourcesRepository } from '@/features/models/domain/resources.repository.interface';
import { ID_RE } from '@/features/models/domain/resources.constants';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import type { IDashboardsRepository } from '@/features/plans/domain/dashboards.repository.interface';
import { SKIN_IMAGE, skinResourceIds } from '@/features/models/domain/model-skin.utils';
import { materialIds } from '@/features/plans/domain/plan-materials.utils';
import type { IPlansRepository } from '@/features/plans/domain/plans.repository.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';

type Seen = { link: GuestLink; now: number; ip: string; limits: GuestLimits };

/** What `plan` answers, and what the other methods need of it. */
type Snapshot = {
  body: string;
  entities: Map<string, string>;
  modelIds: Set<string>;
  materialIds: Set<string>;
  imageIds: Set<string>;
};

const MY_PREFIX = 'my_';
const MAT_ID = /^mat-/;
const withoutThumb = (p: CustomPiece): CustomPiece => {
  // a picture of a model piece for the owner's catalog (it can be 200 KB) and the way back to its original model: a guest draws the piece, never restores it
  const { thumb: _thumb, optimise: _optimise, ...rest } = p;
  return rest;
};

// A plan is up to 5 MB: parsing and cleaning it for every poll of every guest would be a cheap way to burn a small computer. Kept briefly, per link and plan revision.
const g = globalThis as typeof globalThis & { __doshyGuestPlans?: TtlCache<Snapshot> };
const snapshots = (g.__doshyGuestPlans ??= ttlCache<Snapshot>(10_000, 32));

@injectable()
export class GuestAccessUseCase implements IGuestAccessUseCase {
  constructor(
    @inject(GUESTS_TYPES.LinksRepository) private readonly links: IGuestLinksRepository,
    @inject(GUESTS_TYPES.SharedPlanRepository) private readonly shared: IGuestSharedPlanRepository,
    @inject(GUESTS_TYPES.SecretsService) private readonly secrets: IGuestSecretsService,
    @inject(GUESTS_TYPES.LimitsService) private readonly limiter: IGuestLimitsService,
    @inject(GUESTS_TYPES.StatesGateway) private readonly stateGateway: IGuestStatesGateway,
    @inject(PLANS_TYPES.PlansRepository) private readonly plans: IPlansRepository,
    @inject(PLANS_TYPES.DashboardsRepository) private readonly dashboards: IDashboardsRepository,
    @inject(MODELS_TYPES.ResourcesRepository) private readonly resources: IResourcesRepository,
  ) {}

  sessionStatus(scope: DbScope, token: string, caller: GuestCaller, now = Date.now()) {
    const { link } = this.find(scope, token, caller, now);
    return {
      pin: link.pinHash !== null,
      unlocked: link.pinHash === null || this.hasPinCookie(caller, link, now),
    };
  }

  async enterPin(
    scope: DbScope,
    token: string,
    caller: GuestCaller,
    readBody: () => Promise<unknown>,
    now = Date.now(),
  ): Promise<{ pin: false } | { pin: true; cookie: string }> {
    const { link, ip, limits } = this.find(scope, token, caller, now);
    if (link.pinHash === null || link.pinSalt === null) return { pin: false };
    const body = await readBody(); // read first: from the lockout check to counting the try below there must be no `await`, or parallel requests would all pass the check
    const pin = isRecord(body) && typeof body.pin === 'string' ? body.pin : undefined;
    const byAddress = `${ip}|${link.id}`;
    const wait = Math.max(
      limits.pinByAddress.locked(byAddress, now),
      limits.pinByLink.locked(link.id, now),
    );
    if (wait > 0)
      throw new GuestError(
        429,
        'locked',
        `Too many wrong PINs. Try again in ${Math.ceil(wait / 60_000)} minutes.`,
        Math.ceil(wait / 1000),
      );
    const left = limits.pinByAddress.fail(byAddress, now); // counted before the slow check; a right PIN gives the try back below
    const ok = pin !== undefined && (await this.secrets.verifyPin(pin, link.pinHash, link.pinSalt));
    if (!ok) {
      limits.pinByLink.fail(link.id, now);
      const holdMs = left > 0 ? 0 : limits.pinByAddress.locked(byAddress, now); // the try that starts the lockout says how long it lasts, so the page can hold still
      throw new GuestError(
        403,
        'wrong_pin',
        left > 0
          ? `That PIN is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.`
          : 'That PIN is not right. Try again in 15 minutes.',
        holdMs > 0 ? Math.ceil(holdMs / 1000) : undefined,
      );
    }
    limits.pinByAddress.clear(byAddress);
    const ends = Math.min(now + SESSION_TTL_MS, link.expiresAt ?? Infinity);
    const cookie = sessionCookie(
      token,
      this.secrets.signSession({ id: link.id, pin_hash: link.pinHash }, ends),
      (ends - now) / 1000,
      caller.secure,
    );
    return { pin: true, cookie };
  }

  async plan(scope: DbScope, token: string, caller: GuestCaller, now = Date.now()): Promise<string> {
    const { link } = this.authorize(scope, token, caller, now);
    this.links.touch(scope, link, now);
    return (await this.snapshotOf(scope, link)).body;
  }

  async states(
    scope: DbScope,
    token: string,
    caller: GuestCaller,
    now = Date.now(),
  ): Promise<Record<string, GuestState>> {
    const { link } = this.authorize(scope, token, caller, now);
    if (!link.live) throw guestNotFound();
    const { entities } = await this.snapshotOf(scope, link);
    if (!entities.size) return {};
    try {
      return guestStates(
        entities,
        await this.stateGateway.load(scope, this.shared.homeOf(scope, link.dashboardId)),
      );
    } catch {
      throw new GuestError(503, 'unavailable', 'The live states are not available right now.');
    }
  }

  async resource(
    scope: DbScope,
    token: string,
    id: string,
    caller: GuestCaller,
    now = Date.now(),
  ): Promise<GuestFile> {
    const { link, ip, limits } = this.authorize(scope, token, caller, now);
    if (!limits.files.allow(ip, now))
      throw new GuestError(429, 'slow_down', 'Too many downloads. Try again in a minute.', 60);
    const snap = ID_RE.test(id) ? await this.snapshotOf(scope, link) : null;
    const kind = snap?.modelIds.has(id)
      ? 'model'
      : snap?.materialIds.has(id)
        ? 'material'
        : snap?.imageIds.has(id)
          ? 'image'
          : null;
    if (!kind) throw guestNotFound();
    const file = this.resources.get(scope, id);
    if (!file || file.info.kind !== kind) throw guestNotFound();
    return { data: file.data, mime: file.info.mime, size: file.info.size };
  }

  /** The link behind this address, after the per-address request limit. Throws the same 404 for every kind of "no such link". */
  private find(scope: DbScope, token: string, caller: GuestCaller, now: number): Seen {
    const limits = this.limiter.limits();
    const ip = caller.address;
    if (!limits.requests.allow(ip, now)) throw tooMany();
    const found = TOKEN_RE.test(token)
      ? this.links.findByTokenHash(scope, this.secrets.hashToken(token))
      : null;
    const link =
      found && !isExpired(found, now) && this.shared.alive(scope, found.dashboardId) ? found : null;
    if (!link) {
      if (!limits.unknown.allow(ip, now)) throw tooMany();
      throw guestNotFound();
    }
    return { link, now, ip, limits };
  }

  private hasPinCookie(caller: GuestCaller, link: GuestLink, now: number): boolean {
    return (
      link.pinHash !== null &&
      this.secrets.verifySession(
        cookieValue(caller.cookie, SESSION_COOKIE),
        { id: link.id, pin_hash: link.pinHash },
        now,
      )
    );
  }

  /** `find`, and the PIN's cookie when the link has a PIN. */
  private authorize(scope: DbScope, token: string, caller: GuestCaller, now: number): Seen {
    const seen = this.find(scope, token, caller, now);
    if (seen.link.pinHash !== null && !this.hasPinCookie(caller, seen.link, seen.now))
      throw new GuestError(401, 'pin_required', 'This link needs its PIN.');
    return seen;
  }

  private snapshotOf(scope: DbScope, link: GuestLink): Promise<Snapshot> {
    const rev = this.plans.getPlanRev(scope, link.dashboardId);
    if (rev === null) throw guestNotFound();
    return snapshots.get(`${link.id}:${rev}`, async () => this.build(scope, link, rev));
  }

  private build(scope: DbScope, link: GuestLink, rev: number): Snapshot {
    const stored = this.plans.getPlan(scope, link.dashboardId);
    if (!stored) throw guestNotFound();
    let raw: unknown;
    try {
      raw = JSON.parse(stored.json);
    } catch {
      throw guestNotFound();
    }
    const { plan, entities } = guestPlan(raw, { location: link.location, live: link.live });
    const { pieces, models } = this.piecesOf(
      scope,
      new Set(plan.items.map((i) => i.kind).filter((k) => k.startsWith(MY_PREFIX))),
    );
    const name = cleanText(this.dashboards.get(scope, link.dashboardId).name, 60, 'Home');
    const body = JSON.stringify({
      v: 1,
      name,
      rev,
      live: link.live,
      location: link.location,
      ...this.shared.look(scope, link.dashboardId),
      plan,
      pieces,
      models,
    });
    // the pictures the item skins wear (src/features/models/domain/model-skin.utils.ts): uploads and Poly Haven textures only. A floor photo is never served to a guest, so a skin that names one shows the model's own look
    const skinned = skinResourceIds(plan.items);
    return {
      body,
      entities,
      modelIds: new Set(models.map((m) => m.id)),
      materialIds: new Set([...materialIds(plan), ...skinned.filter((id) => MAT_ID.test(id))]),
      imageIds: new Set(skinned.filter((id) => SKIN_IMAGE.idRe.test(id))),
    };
  }

  /** The custom pieces a plan uses (re-checked like any file), and the model files they point at that exist. */
  private piecesOf(scope: DbScope, kinds: Set<string>) {
    const pieces = kinds.size
      ? this.resources
          .list(scope, { kind: 'piece', inline: true })
          .flatMap((r) => cleanPiece(r.json) ?? [])
          .filter((p) => kinds.has(p.kind))
          .map(withoutThumb)
      : [];
    const models = pieces.flatMap((p) =>
      p.model && this.resources.info(scope, p.model.id)?.kind === 'model'
        ? [{ id: p.model.id, ext: p.model.ext }]
        : [],
    );
    return { pieces, models };
  }
}

const tooMany = () =>
  new GuestError(429, 'slow_down', 'Too many requests. Try again in a minute.', 60);
