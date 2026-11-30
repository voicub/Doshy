/**
 * Files that the coverage report does not count, each with the reason. Keep this list short and honest: a file only
 * belongs here when it has no logic of its own to assert (types, DI wiring) or it can only run in a real browser or on
 * a GPU. Never add a file because it is hard to test; split the logic out of it and test that instead.
 * Paths are globs relative to the repo root.
 */
export const COVERAGE_EXCLUSIONS: ReadonlyArray<readonly [glob: string, reason: string]> = [
  ['src/**/*.types.ts', 'Types and DI symbols only'],
  ['src/**/*.interface.ts', 'Interfaces only'],
  ['src/**/*.module.ts', 'Inversify bindings (composition root wiring)'],
  ['src/features/lovelace/presentation/**', 'Custom elements and DOM glue: they need a browser, so scripts/lovelace-cards-browser.test.mjs drives them in a real Chrome on the fake Lovelace page; their logic lives in domain/ and is unit tested'],
];
