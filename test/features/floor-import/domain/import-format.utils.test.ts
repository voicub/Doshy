import { describe, expect, it } from 'vitest';
import { sniffFloorFormat } from '@/features/floor-import/domain/import-format.utils';

describe('sniffFloorFormat', () => {
  it('trusts a specific extension over the content', () => {
    expect(sniffFloorFormat('Plan.DXF', '')).toBe('dxf');
    expect(sniffFloorFormat('a.svg', '')).toBe('svg');
    expect(sniffFloorFormat('a.geojson', '')).toBe('geojson');
    expect(sniffFloorFormat('a.pdf', '')).toBe('pdf');
    for (const ext of ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif'])
      expect(sniffFloorFormat(`a.${ext}`, '')).toBe('image');
  });

  it('reads DXF from its first lines', () => {
    expect(sniffFloorFormat('x', '0\nSECTION\n2\nHEADER')).toBe('dxf');
    expect(sniffFloorFormat('x.txt', '\uFEFF  0\r\nSECTION\r\n  2\r\nHEADER')).toBe('dxf');
  });

  it('reads SVG with or without an XML prolog', () => {
    expect(sniffFloorFormat('x', '<svg xmlns="http://www.w3.org/2000/svg">')).toBe('svg');
    expect(sniffFloorFormat('x', '<?xml version="1.0"?>\n<!-- c -->\n<svg width="1">')).toBe('svg');
    expect(sniffFloorFormat('x', '<?xml version="1.0"?><html></html>')).toBe('unknown');
  });

  it('tells GeoJSON and RoomPlan apart inside a .json file', () => {
    expect(sniffFloorFormat('a.json', '{"type":"FeatureCollection","features":[]}')).toBe(
      'geojson',
    );
    expect(sniffFloorFormat('a.json', '{ "type" : "Polygon", "coordinates": [] }')).toBe('geojson');
    expect(
      sniffFloorFormat(
        'a.json',
        '{"walls":[{"category":{"wall":{}},"transform":[[1,0,0,0]]}],"doors":[]}',
      ),
    ).toBe('roomplan');
    expect(sniffFloorFormat('a.json', '{"rooms":[{"walls":[],"objects":[]}]}')).toBe('roomplan');
    expect(sniffFloorFormat('a.json', '{"hello":"world"}')).toBe('unknown');
    expect(sniffFloorFormat('a.json', 'not json')).toBe('unknown');
  });

  it('reads PDF by its signature', () => {
    expect(sniffFloorFormat('scan', '%PDF-1.7\n')).toBe('pdf');
  });

  it('does not mistake odd extensions for known ones', () => {
    expect(sniffFloorFormat('constructor', '')).toBe('unknown');
    expect(sniffFloorFormat('a.__proto__', '')).toBe('unknown');
    expect(sniffFloorFormat('', '')).toBe('unknown');
  });
});
