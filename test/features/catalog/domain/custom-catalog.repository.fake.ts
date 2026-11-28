import { FakeBase } from '@test/support/fake-base';
import type {
  CustomCatalogStorage,
  ICustomCatalogRepository,
} from '@/features/catalog/domain/custom-catalog.repository.interface';

/** In-memory document store of the user's own pieces: what is written stays readable, and `deliver` plays the server (or another tab) sending new text. */
export class FakeCustomCatalogRepository
  extends FakeBase<keyof ICustomCatalogRepository>
  implements ICustomCatalogRepository
{
  readonly name = 'housey-custom';
  readonly version = 1;
  readonly texts = new Map<string, string>();
  private onData: () => void = () => undefined;

  storage(): CustomCatalogStorage {
    this.record('storage', []);
    return {
      getItem: (key) => this.texts.get(key) ?? null,
      setItem: (key, value) => {
        this.texts.set(key, value);
      },
      removeItem: (key) => {
        this.texts.delete(key);
      },
      bind: (onData) => {
        this.onData = onData;
      },
    };
  }

  /** The stored text under the document name, parsed. */
  stored(): unknown {
    const text = this.texts.get(this.name);
    return text === undefined ? undefined : JSON.parse(text);
  }

  /** New text arrives from outside: the store is told to read it again. */
  deliver(state: unknown): void {
    this.texts.set(this.name, JSON.stringify(state));
    this.onData();
  }
}
