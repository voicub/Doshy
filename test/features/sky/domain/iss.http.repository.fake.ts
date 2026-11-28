import { FakeBase } from '@test/support/fake-base';
import type { IIssClient } from '@/features/sky/domain/iss.http.repository.interface';
import type { IssReading } from '@/features/sky/domain/iss-feed.utils';

/** The browser client in memory: `read` answers the reading the test set, and remembers it as the latest one. */
export class FakeIssClient extends FakeBase<keyof IIssClient> implements IIssClient {
  private reading: IssReading = { fix: null, prevFix: null, status: 'unavailable' };
  private last: IssReading | null = null;

  setReading(reading: IssReading): this {
    this.reading = reading;
    return this;
  }

  latest(): IssReading | null {
    this.record('latest', []);
    return this.last;
  }

  async read(): Promise<IssReading> {
    await this.enter('read', []);
    this.last = this.reading;
    return this.reading;
  }
}
