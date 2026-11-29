import type { IssFeed } from './iss.gateway.interface';

export interface IIssUseCase {
  /** The station's position for the route: whatever the gateway knows, and `{ unavailable: true }` when it fails in a way it did not expect. */
  current(): Promise<IssFeed>;
}
