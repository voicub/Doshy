import type { Cmd } from './command.model';

/** A row of the "Actions" group: `act:<id>`, searched by its label and its note. */
export function actionRow(id: string, label: string, run: () => void, meta?: string): Cmd {
  return { id: `act:${id}`, group: 'Actions', label, hay: `${label} ${meta ?? ''}`, meta, run };
}
