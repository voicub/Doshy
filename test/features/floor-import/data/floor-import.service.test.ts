import { describe, expect, it } from 'vitest';
import { FloorImportService } from '@/features/floor-import/data/floor-import.service';
import { PDF_EXPLAINED } from '@/features/floor-import/domain/floor-import.model';
import { flatDxf } from '@test/features/floor-import/domain/dxf-svg.fixture';

const service = new FloorImportService();
const file = (parts: string[], name: string) => new File(parts, name);

describe('FloorImportService', () => {
  it('reads a DXF into a drawing', async () => {
    const got = await service.read(file([flatDxf()], 'flat.dxf'));
    expect(got.kind).toBe('drawing');
    if (got.kind === 'drawing') expect(got.parsed.measured.walls.length).toBeGreaterThan(0);
  });

  it('sends a picture to the trace image and explains a PDF', async () => {
    expect((await service.read(file(['x'], 'plan.png'))).kind).toBe('picture');
    expect(await service.read(file(['%PDF-1.4'], 'plan.pdf'))).toEqual({ kind: 'failed', message: PDF_EXPLAINED });
  });

  it('treats an SVG with no shapes as a picture and an unknown file as a failure', async () => {
    expect((await service.read(file(['<svg xmlns="http://www.w3.org/2000/svg"><image href="x.png"/></svg>'], 'p.svg'))).kind).toBe('picture');
    expect((await service.read(file(['hello'], 'notes.txt'))).kind).toBe('failed');
  });

  it('gives a plain message for a broken DXF instead of throwing', async () => {
    const got = await service.read(file(['0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n'], 'empty.dxf'));
    expect(got).toMatchObject({ kind: 'failed' });
  });
});
