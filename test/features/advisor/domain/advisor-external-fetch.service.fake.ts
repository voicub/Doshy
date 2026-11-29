import { FakeBase } from '@test/support/fake-base';
import type { IAdvisorExternalFetch } from '@/features/advisor/domain/advisor-external-fetch.service.interface';

export class FakeAdvisorExternalFetch
  extends FakeBase<keyof IAdvisorExternalFetch>
  implements IAdvisorExternalFetch
{
  on = true;
  /** The body each URL answers (by href); a URL not listed is "Source unavailable". */
  bodies = new Map<string, string>();

  enabled(): boolean {
    this.record('enabled', []);
    return this.on;
  }

  async text(url: URL): Promise<string> {
    await this.enter('text', [url.href]);
    if (!this.on) throw new Error('External data disabled');
    const body = this.bodies.get(url.href);
    if (body === undefined) throw new Error('Source unavailable');
    return body;
  }
}
