/** The keys the finder's libraries read from the server environment (`.env.local`, or the Doshy add-on options through `scripts/addon-env.mjs`). */
export type ModelKeyName = 'SKETCHFAB_TOKEN' | 'POLY_PIZZA_KEY';

/** What the sources take from their surroundings. Read on every use, so a key added later is picked up without a restart of the browser. A key is never logged, replied or put in an error. */
export interface IModelSourceEnv {
  /** The value, trimmed; undefined when unset or empty. */
  key(name: ModelKeyName): string | undefined;
  /** `Doshy/<version> (+https://github.com/voicub/Doshy; 3D model finder)`: sent to every library that asks apps to say who they are. */
  readonly userAgent: string;
  /** "From a link" is on: not when `DOSHY_GUEST_ONLY=1` (the public copy) or `DOSHY_MODEL_LINKS=off`. */
  linksAllowed(): boolean;
}
