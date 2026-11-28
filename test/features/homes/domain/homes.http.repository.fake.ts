import { FakeBase } from '@test/support/fake-base';
import type { IHomesClient } from '@/features/homes/domain/homes.http.repository.interface';
import type {
  Home,
  HomePatchInput,
  HomesAnswer,
  NewHomeInput,
  TestHomeInput,
  TestResult,
} from '@/features/homes/domain/homes.model';
import { makeHome, makeHomesAnswer } from './home.fixture';

/**
 * In-memory homes: the list keeps its order, ids are generated, a removed home is gone. `testResult` is what trying an address says.
 * The main home and the lock reason are plain fields a test can change.
 */
export class FakeHomesClient extends FakeBase<keyof IHomesClient> implements IHomesClient {
  homes: Home[];
  locked: string | null = null;
  testResult: TestResult = { ok: true, version: '2025.1.0', locationName: 'Home' };
  private next = 1;

  constructor(homes: Home[] = []) {
    super();
    this.homes = homes;
  }

  async list(): Promise<HomesAnswer> {
    await this.enter('list', []);
    return makeHomesAnswer({ homes: this.homes, locked: this.locked });
  }

  async add(input: NewHomeInput): Promise<{ home: Home }> {
    await this.enter('add', [input]);
    const home = makeHome({ id: `fake${this.next++}`, name: input.name, url: input.url });
    this.homes = [...this.homes, home];
    return { home };
  }

  async patch(id: string, patch: HomePatchInput): Promise<{ home: Home }> {
    await this.enter('patch', [id, patch]);
    const found = this.homes.find((h) => h.id === id);
    if (!found) throw new Error('That home is not set up (any more).');
    const home = {
      ...found,
      ...(patch.name ? { name: patch.name } : {}),
      ...(patch.url ? { url: patch.url } : {}),
    };
    this.homes = this.homes.map((h) => (h.id === id ? home : h));
    return { home };
  }

  async remove(id: string, movePlans: boolean): Promise<{ ok: true }> {
    await this.enter('remove', [id, movePlans]);
    this.homes = this.homes.filter((h) => h.id !== id);
    return { ok: true };
  }

  async test(input: TestHomeInput): Promise<TestResult> {
    await this.enter('test', [input]);
    return this.testResult;
  }
}
