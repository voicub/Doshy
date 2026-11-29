import { FakeBase } from '@test/support/fake-base';
import type {
  IMaterialFileRepository,
  MaterialFile,
} from '@/features/scene3d/domain/material-file.repository.interface';

/** The stored material files in memory: `read` answers what the test put in and null for anything else. */
export class FakeMaterialFileRepository
  extends FakeBase<keyof IMaterialFileRepository>
  implements IMaterialFileRepository
{
  private readonly files = new Map<string, MaterialFile>();

  put(id: string, file: MaterialFile): this {
    this.files.set(id, file);
    return this;
  }

  async read(id: string): Promise<MaterialFile | null> {
    await this.enter('read', [id]);
    return this.files.get(id) ?? null;
  }
}
