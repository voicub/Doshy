import { errorMessage } from '@/core/utils/guards.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { readPlanFile } from '@/features/plans/application/plan-file.service';

/** Opens the file picker for a plan file and replaces the plan with it. `say` gets the reason a floor plan picture was left out, or why the file is not a plan. */
export function pickPlanFile(say: (text: string | null) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json';
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      let note: string | null = null; // why the plan opened without its floor plan picture, if it did
      useStore.getState().setPlan(await readPlanFile(file, (n) => (note = n)));
      say(note);
    } catch (e) {
      say(`Invalid plan file: ${errorMessage(e)}`);
    }
  };
  input.click();
}
