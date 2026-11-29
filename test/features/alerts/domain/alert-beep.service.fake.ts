import { FakeBase } from '@test/support/fake-base';
import type { IAlertBeepService } from '@/features/alerts/domain/alert-beep.service.interface';

export class FakeAlertBeepService
  extends FakeBase<keyof IAlertBeepService>
  implements IAlertBeepService
{
  stopped = 0;

  watchForGesture(): () => void {
    this.record('watchForGesture', []);
    return () => {
      this.stopped++;
    };
  }

  play(): void {
    this.record('play', []);
  }
}
