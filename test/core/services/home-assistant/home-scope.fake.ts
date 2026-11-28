import { FakeBase } from '@test/support/fake-base';
import { HOME_HEADER } from '@/core/services/home-assistant/ha.types';
import type { IHomeScope } from '@/core/services/home-assistant/home-scope.service.interface';

/**
 * In-memory home on screen: `home` is what the plan shows (null = the main home). `switchTo` changes it the way the real adapter does when another plan comes on
 * screen (listeners are told, and only when the home really changed). `holdNext('whenKnown')` keeps requests waiting, like the first poll before the plan list is there.
 */
export class FakeHomeScope extends FakeBase<keyof IHomeScope> implements IHomeScope {
  private home: string | null;
  private readonly listeners = new Set<(id: string | null) => void>();

  constructor(home: string | null = null) {
    super();
    this.home = home;
  }

  current(): string | null {
    this.record('current', []);
    return this.home;
  }

  headers(): Record<string, string> {
    this.record('headers', []);
    return this.home === null ? {} : { [HOME_HEADER]: this.home };
  }

  onChange(listener: (id: string | null) => void): () => void {
    this.record('onChange', []);
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  async whenKnown(): Promise<void> {
    await this.enter('whenKnown', []);
  }

  pin(id: string | null): void {
    this.record('pin', [id]);
    this.switchTo(id);
  }

  /** Another home comes on screen. */
  switchTo(id: string | null): void {
    const changed = this.home !== id;
    this.home = id;
    if (changed) for (const listener of this.listeners) listener(id);
  }
}
