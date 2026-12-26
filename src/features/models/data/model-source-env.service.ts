import { injectable } from 'inversify';
import type {
  IModelSourceEnv,
  ModelKeyName,
} from '@/features/models/domain/model-source-env.service.interface';

/** The owner's keys from the server environment (`.env.local`), read on every call so a key added later is picked up. */
@injectable()
export class ModelSourceEnv implements IModelSourceEnv {
  get userAgent(): string {
    return `Doshy/${process.env.NEXT_PUBLIC_DOSHY_VERSION ?? 'dev'} (+https://github.com/voicub/Doshy; 3D model finder)`;
  }

  key(name: ModelKeyName): string | undefined {
    return process.env[name]?.trim() || undefined;
  }

  linksAllowed(): boolean {
    const off = (process.env.DOSHY_MODEL_LINKS ?? '').trim().toLowerCase();
    return process.env.DOSHY_GUEST_ONLY !== '1' && !['off', '0', 'false'].includes(off);
  }
}
