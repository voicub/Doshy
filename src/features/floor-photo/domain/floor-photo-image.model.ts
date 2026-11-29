import type { FloorPhoto } from '@/features/floor-photo/domain/floor-photo.model';

/** A chosen photo opened on a canvas, at most 2048 px on its long side. `free` empties the canvas. */
export type Picture = { canvas: HTMLCanvasElement; w: number; h: number; free: () => void };

/** The outcome of storing a finished texture: the floor photo that points at it, or plain words for the person. */
export type Kept = { ok: true; photo: FloorPhoto } | { ok: false; message: string };
