import type { GuestReply } from './guest-data.utils';
import type { Got } from './guest-screen.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';

/**
 * The guest page's calls to its own link's API (src/app/api/guest/<token>/*). Every answer is checked before the page uses it, and a failure comes back as a value with
 * plain words and the server's status, never as an exception: the page decides what each one means (no such link, PIN needed, too many tries, offline).
 */
export interface IGuestApiClient {
  /** Does this link ask for a PIN, and is this browser already in? */
  fetchSession(token: string): Promise<Got<{ pin: boolean; unlocked: boolean }>>;
  /** Try a PIN. The right one makes the server set the session cookie (this page never sees it). */
  sendPin(token: string, pin: string): Promise<Got<true>>;
  /** The shared plan with the custom pieces it uses. */
  fetchPlan(token: string): Promise<Got<GuestReply>>;
  /** The read-only live states (a link made with "show live states"). */
  fetchStates(token: string): Promise<Got<Record<string, HAState>>>;
  /** A 3D model file or texture of the shared plan, or undefined (a piece then shows its stand-in box). Not kept in this browser. */
  fetchModel(
    token: string,
    id: string,
  ): Promise<{ ext: 'glb' | 'gltf'; buf: ArrayBuffer } | undefined>;
}
