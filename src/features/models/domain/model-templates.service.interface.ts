import type { Template, ThumbSize } from './model-template.model';

/** The parsed models of the page: one template per stored model, shared by every placed copy (copies reuse its geometry and materials). */
export interface IModelTemplates {
  /** The template for a stored model (null when the file is not on this device or cannot be read). Pair every call with `release`. */
  acquire(id: string): Promise<Template | null>;
  /** A model nobody shows is freed a moment after its last piece leaves the scene. */
  release(id: string): void;
  /** Hands over a template that was just parsed for an import, so placing the new piece does not parse the file a second time. */
  prime(id: string, t: Template): void;
  /** A small picture of the model at the size the user chose, for the catalog (a throwaway canvas that is freed). */
  renderThumb(
    t: Template,
    dims: { w: number; d: number; h: number },
    px?: ThumbSize,
  ): Promise<string>;
}
