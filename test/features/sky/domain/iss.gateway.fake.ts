import { FakeBase } from '@test/support/fake-base';
import type { IIssGateway, IssFeed } from '@/features/sky/domain/iss.gateway.interface';

/** Answers what the test set up; `{ unavailable: true }` until then, like the real service when the position service is down. */
export class FakeIssGateway extends FakeBase<keyof IIssGateway> implements IIssGateway {
  private feed: IssFeed = { unavailable: true };

  setFeed(feed: IssFeed): this {
    this.feed = feed;
    return this;
  }

  async current(): Promise<IssFeed> {
    await this.enter('current', []);
    return this.feed;
  }
}
