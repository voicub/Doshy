import { Group, Vector3 } from 'three';
import type { Template } from '@/features/models/domain/model-template.model';

/** A parsed model with nothing in it: enough to tell templates apart and to see them freed. */
export function makeTemplate(size = new Vector3(1, 1, 1)): Template {
  return { root: new Group(), size };
}
