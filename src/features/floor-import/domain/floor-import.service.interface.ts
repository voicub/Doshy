import type { ParsedFloor } from './floor-import.model';

/** What a chosen file turned out to be: a drawing to preview, a picture for the trace image, or why it cannot be used (plain words). */
export type ReadFloor =
  | { kind: 'drawing'; parsed: ParsedFloor; name: string }
  | { kind: 'picture' }
  | { kind: 'failed'; message: string };

export interface IFloorImportService {
  /** Reads and understands one file: DXF, SVG, GeoJSON, RoomPlan JSON, or a picture. Never rejects. */
  read(file: File): Promise<ReadFloor>;
}
