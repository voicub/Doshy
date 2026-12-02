import { injectable } from 'inversify';
import { PDF_EXPLAINED } from '@/features/floor-import/domain/floor-import.model';
import { parseDxf } from '@/features/floor-import/domain/dxf-parse.utils';
import { MAX_FLOOR_FILE_BYTES, type ParseResult } from '@/features/floor-import/domain/floor-import.model';
import type { IFloorImportService, ReadFloor } from '@/features/floor-import/domain/floor-import.service.interface';
import { parseGeoJson } from '@/features/floor-import/domain/geojson-parse.utils';
import { sniffFloorFormat } from '@/features/floor-import/domain/import-format.utils';
import { parseRoomPlan } from '@/features/floor-import/domain/roomplan-parse.utils';
import { parseSvg, svgLooksVector } from '@/features/floor-import/domain/svg-parse.utils';

const HEAD_BYTES = 4096;
const TOO_BIG = 'That file is too big (over 25 MB). Export only the floor you need and try again.';
const UNKNOWN =
  'This file type is not recognised. Choose a DXF, SVG, GeoJSON or RoomPlan JSON drawing, or a PNG, JPG or WebP picture.';

const parsers: Record<'dxf' | 'svg' | 'geojson' | 'roomplan', (text: string) => ParseResult> = {
  dxf: parseDxf,
  svg: parseSvg,
  geojson: parseGeoJson,
  roomplan: parseRoomPlan,
};

/** Reads a chosen floor plan file in the browser: sniffs the kind, reads the text, hands it to the matching parser. A PDF is refused with the reason, a picture goes to the trace image. */
@injectable()
export class FloorImportService implements IFloorImportService {
  async read(file: File): Promise<ReadFloor> {
    if (file.size > MAX_FLOOR_FILE_BYTES) return { kind: 'failed', message: TOO_BIG };
    try {
      const head = await file.slice(0, HEAD_BYTES).text();
      const format = sniffFloorFormat(file.name, head);
      if (format === 'pdf') return { kind: 'failed', message: PDF_EXPLAINED };
      if (format === 'image') return { kind: 'picture' };
      if (format === 'unknown') return { kind: 'failed', message: UNKNOWN };
      const text = await file.text();
      if (format === 'svg' && !svgLooksVector(text)) return { kind: 'picture' };
      const got = parsers[format](text);
      return got.ok ? { kind: 'drawing', parsed: got.parsed, name: file.name } : { kind: 'failed', message: got.message };
    } catch {
      return { kind: 'failed', message: 'This file could not be read. Try exporting it again.' };
    }
  }
}
