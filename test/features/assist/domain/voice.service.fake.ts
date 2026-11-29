import { FakeBase } from '@test/support/fake-base';
import type { IVoiceService } from '@/features/assist/domain/voice.service.interface';

/** A device that can listen when `canListen`; `hear` and `finish` play what the recogniser would do for the last `listen`. */
export class FakeVoiceService extends FakeBase<keyof IVoiceService> implements IVoiceService {
  canListen = true;
  private onText: ((text: string, final: boolean) => void) | null = null;
  private onEnd: ((problem?: string) => void) | null = null;

  available(): boolean {
    this.record('available', []);
    return this.canListen;
  }

  listen(
    onText: (text: string, final: boolean) => void,
    onEnd: (problem?: string) => void,
  ): (() => void) | null {
    this.record('listen', []);
    if (!this.canListen) return null;
    this.onText = onText;
    this.onEnd = onEnd;
    return () => this.record('listen', ['stop']);
  }

  speak(text: string): void {
    this.record('speak', [text]);
  }

  hear(text: string, final = true): void {
    this.onText?.(text, final);
  }

  finish(problem?: string): void {
    this.onEnd?.(problem);
  }
}
