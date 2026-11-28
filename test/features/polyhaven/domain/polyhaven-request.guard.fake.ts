import { FakeBase } from '@test/support/fake-base';
import type { IPolyHavenRequestGuard } from '@/features/polyhaven/domain/polyhaven-request.guard.interface';
import type { PhFailure } from '@/features/polyhaven/domain/polyhaven.usecase.interface';

/** Lets everything through until `refuseWith` sets a refusal. */
export class FakePolyHavenRequestGuard
  extends FakeBase<keyof IPolyHavenRequestGuard>
  implements IPolyHavenRequestGuard
{
  private refusal: PhFailure | null = null;

  refuseWith(refusal: PhFailure | null): this {
    this.refusal = refusal;
    return this;
  }

  check(): PhFailure | null {
    this.record('check', []);
    return this.refusal;
  }

  allowUpstream(cdn: boolean): boolean {
    this.record('allowUpstream', [cdn]);
    return true;
  }
}
