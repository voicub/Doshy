import type { Mesh } from 'three';

/**
 * The result of looking for the separate objects inside one parsed model (`Template.root`, src/features/models/domain/model-template.model.ts), for the
 * Split parts tool. Nothing here is stored: the owner's choice ends as a NEW model file with only the chosen parts (docs/models.md, "Splitting a model into
 * parts"). A detection points into the template it was made from (meshes and triangle lists), so it is only valid while that template is alive.
 *
 * How parts are found (`source`), best first:
 * - `nodes`: the named top-level objects of the file's own hierarchy (wrapper nodes with one child are looked through) and repeated meshes shared by several
 *   nodes. Each part is a whole subtree.
 * - `loose`: one mesh (or several merged meshes, as the import optimiser writes them) holding several disconnected pieces: parts are the connected components
 *   of the triangles, welded by position across all meshes of the "near" group, so a part with two materials stays one part. Touching pieces that share
 *   vertices stay together (limit).
 */
export type PartSource = 'nodes' | 'loose';

/** The triangles one part has in one mesh: `tris` are triangle numbers of that mesh (index buffer order / 3); null means every triangle of the mesh. */
export type PartPiece = { mesh: Mesh; tris: Uint32Array | null };

export type ModelPart = {
  /** Unique inside one detection ("p1", "p2", ...), in the order shown. */
  id: string;
  /** The node's name, else "Part 3" (1-based, the order shown). A repeated node name is kept: the list also shows the size and triangles. */
  name: string;
  triangles: number;
  /** Size in metres of the template (the file's own unit), along x (width), y (height), z (depth). */
  size: { x: number; y: number; z: number };
  /** Bounding box in the template root's space (the same space the template stands in: base on y = 0). */
  min: [number, number, number];
  max: [number, number, number];
  /** Parts with the same `group` are the same shape: instances of one mesh, or the same triangle count and size within 2 percent. One piece is enough for a group. */
  group: string;
  pieces: PartPiece[];
};

export type PartsDetection = {
  source: PartSource;
  parts: ModelPart[];
  /** Triangles of every part together. */
  triangles: number;
  /** The model was big (over 200 000 triangles): connectivity was found on a coarser welding grid, so small gaps may have been missed. */
  coarse: boolean;
  /** A plain sentence for the owner when the model has fewer than two parts ("This model is one solid object, so there is nothing to split."). */
  reason?: string;
};

/** How the chosen parts become pieces: one piece with them all, one piece per part, or one piece per group of identical parts (N identical cubes make ONE piece). */
export type SplitMode = 'together' | 'each' | 'groups';
