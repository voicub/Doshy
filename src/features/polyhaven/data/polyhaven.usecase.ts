import { inject, injectable } from 'inversify';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import { errorMessage } from '@/core/utils/guards.utils';
import { sniffImage } from '@/core/utils/image-sniff.utils';
import { PhError } from '@/features/polyhaven/domain/polyhaven.errors';
import type { DownloadKind, IPolyHavenGateway } from '@/features/polyhaven/domain/polyhaven.gateway.interface';
import type { IPolyHavenRequestGuard } from '@/features/polyhaven/domain/polyhaven-request.guard.interface';
import { POLYHAVEN_TYPES } from '@/features/polyhaven/domain/polyhaven.types';
import type { IPolyHavenUseCase, PhFailure, PhResult } from '@/features/polyhaven/domain/polyhaven.usecase.interface';
import { creditLine, isAssetId, isPhType, MAX_QUERY_CHARS, PH_FILTERS, queryItems, type HdriRes } from '@/features/polyhaven/domain/polyhaven.utils';

const KINDS: readonly DownloadKind[] = ['hdri', 'material', 'model'];

const refusal = (error: string, status = 400): PhFailure => ({ ok: false, status, body: { error } });
const done = <T>(value: T): PhResult<T> => ({ ok: true, value });

@injectable()
export class PolyHavenUseCase implements IPolyHavenUseCase {
  constructor(
    @inject(POLYHAVEN_TYPES.Gateway) private readonly gateway: IPolyHavenGateway,
    @inject(POLYHAVEN_TYPES.RequestGuard) private readonly guard: IPolyHavenRequestGuard,
    @inject(LOGGER_TYPES.LoggerService) private readonly logger: ILoggerService,
  ) {}

  assets: IPolyHavenUseCase['assets'] = (type, q, filter, page, limit) =>
    this.run(async () => {
      if (!isPhType(type)) return refusal('Say which kind of asset: hdris, textures or models.');
      const query = q ?? '';
      const chip = filter ?? undefined;
      if (query.length > MAX_QUERY_CHARS || (chip !== undefined && !PH_FILTERS[type].some((f) => f.id === chip))) return refusal('That search is not valid.');
      const pageNo = Number(page ?? 0);
      const limitNo = Number(limit ?? 48);
      if (!Number.isFinite(pageNo) || !Number.isFinite(limitNo)) return refusal('That page is not valid.');
      return done(queryItems(await this.gateway.list(type), type, { q: query, filter: chip, page: pageNo, limit: limitNo }));
    });

  info: IPolyHavenUseCase['info'] = (type, id) =>
    this.run(async () => {
      if (!isPhType(type) || !isAssetId(id)) return refusal('That is not a Poly Haven asset.');
      const item = await this.gateway.item(type, id);
      if (!item) return refusal('Poly Haven does not have that asset.', 404);
      return done({ item, credit: creditLine(item) });
    });

  thumb: IPolyHavenUseCase['thumb'] = (id, w, v) =>
    this.run(async () => {
      const version = v ?? undefined;
      if (!isAssetId(id) || (version !== undefined && !/^[a-f0-9]{4,16}$/.test(version))) return refusal('That is not a Poly Haven picture.');
      const bytes = await this.gateway.thumb(id, w === '128' ? 128 : 256, version);
      return done({ bytes, mime: sniffImage(bytes) ?? 'image/webp', versioned: version !== undefined });
    });

  download: IPolyHavenUseCase['download'] = (kind, id, res) =>
    this.run(async () => {
      const which = KINDS.find((k) => k === kind);
      const size: HdriRes | undefined = res === '2k' ? '2k' : res === '1k' || res === null ? '1k' : undefined;
      if (!which || !isAssetId(id) || !size) return refusal('That download is not valid.');
      return done(await this.gateway.download(which, id, size));
    });

  /** The guard first, then `fn`; whatever it throws becomes a plain reply: only `PhError` text reaches the browser. */
  private async run<T>(fn: () => Promise<PhResult<T>>): Promise<PhResult<T>> {
    const refused = this.guard.check();
    if (refused) return refused;
    try {
      return await fn();
    } catch (e) {
      if (e instanceof PhError) return { ok: false, status: e.status, body: { error: e.message, code: e.status === 503 ? 'offline' : 'failed' } };
      this.logger.error(`poly haven: ${errorMessage(e)}`);
      return { ok: false, status: 500, body: { error: 'Something went wrong fetching from Poly Haven.', code: 'failed' } };
    }
  }
}
