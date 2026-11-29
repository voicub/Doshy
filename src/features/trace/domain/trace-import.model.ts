import type { Trace } from '@/features/plans/domain/design-types.model';
import type { Seg } from '@/features/trace/domain/trace-detect.utils';

/** The outcome of choosing a picture: the placed image, or the plain words for why it could not be used. */
export type Imported = { ok: true; trace: Trace } | { ok: false; message: string };

/** The outcome of looking for walls: the strokes found, or the reason (an empty message means the person cancelled). */
export type DetectResult = { ok: true; segs: Seg[] } | { ok: false; message: string };

/** The stored picture's pixels, as a canvas gives them. */
export type TracePixels = { data: Uint8ClampedArray; w: number; h: number };

/** What the server keeps next to a stored floor plan picture. */
export type TraceImageMeta = { use: 'trace'; w: number; h: number };

/** A stored picture's bytes and type. */
export type TraceImageFile = { mime: string; buf: ArrayBuffer };
