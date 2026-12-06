// Pure: the words for the scene that ran last. Shared by the Notices tray and the mobile dashboard's own toast.
import { plainError } from '@/core/utils/plain-error.utils';
import type { SceneRun } from '@/features/scenes/application/scenes-run.store';

/** `Running "Movie night"...`, `"Movie night" is on`, `Done: Lights off`, `"Movie night" ran, but some devices did not answer`, ... */
export function sceneRunTitle(run: SceneRun): string {
  const what = run.command ? run.name : `"${run.name}"`;
  if (run.restored) return `Restored what ${what} changed`;
  if (run.phase === 'running')
    return run.restoring ? 'Putting things back...' : `Running ${what}...`;
  if (run.phase === 'done') return run.command ? `Done: ${run.name}` : `${what} is on`;
  return run.phase === 'partial'
    ? `${what} ran, but some devices did not answer`
    : `${what} did not run`;
}

/** A line of the problem list: "Kitchen light: no answer" stays as it is, a whole-run failure ("Failed to fetch") becomes a sentence. */
const plainProblem = (p: string): string => (p.includes(': ') ? p : plainError(p, p));

/** The devices that did not answer, at most four lines and "and N more". */
export function sceneRunProblems(run: SceneRun): string[] {
  const shown = run.problems.slice(0, 4).map(plainProblem);
  return run.problems.length > 4 ? [...shown, `and ${run.problems.length - 4} more`] : shown;
}
