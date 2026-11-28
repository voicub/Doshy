import { injectable } from 'inversify';
import type { ISketchfabEnv } from '@/features/models/domain/sketchfab-env.service.interface';

/** The real network and the owner's token from `SKETCHFAB_TOKEN` (in `.env.local`), read when asked. */
@injectable()
export class SketchfabEnv implements ISketchfabEnv {
  get fetch(): typeof fetch {
    return globalThis.fetch;
  }

  get token(): string | undefined {
    return process.env.SKETCHFAB_TOKEN;
  }
}
