/**
 * Which Home Assistant the dashboard is showing right now (docs/multi-home.md). Every plan names one (`Dashboard.haConnection`, null = the main home the server
 * was set up with). The homes feature binds the adapter that follows the plan on screen; everything else asks through `haFetch` and the helpers of
 * ha-home.utils.ts, never through the implementation.
 */
export interface IHomeScope {
  /** The connection id of the home on screen, or null for the main home. */
  current(): string | null;
  /** The request headers for the home on screen: none for the main home (a request without the header IS the main home, as before there were several). */
  headers(): Record<string, string>;
  /** Be told when another home comes on screen (never for a switch between two plans of the same home). Returns the unsubscribe. */
  onChange(listener: (id: string | null) => void): () => void;
  /** Resolves once the plan on screen has said which home it shows, so the first poll asks the right one. Never waits for ever: after a few seconds the main home is assumed. */
  whenKnown(): Promise<void>;
  /** A page that names its own home (a mobile dashboard) says so here; from then on the plan on screen no longer decides which home is asked. */
  pin(id: string | null): void;
}
