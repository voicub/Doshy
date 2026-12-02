// Guesses what kind of floor plan file this is, from its name and the first couple of KB of its text. The extension decides when it is specific;
// a plain `.json` (or no extension) is told apart by its content. Pure.
export type FloorFormat = 'dxf' | 'svg' | 'geojson' | 'roomplan' | 'image' | 'pdf' | 'unknown';

const BY_EXTENSION: Record<string, FloorFormat> = {
  dxf: 'dxf',
  svg: 'svg',
  geojson: 'geojson',
  pdf: 'pdf',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  webp: 'image',
  gif: 'image',
  bmp: 'image',
  avif: 'image',
  heic: 'image',
  heif: 'image',
};

const GEOJSON_TYPE =
  /"type"\s*:\s*"(?:FeatureCollection|Feature|GeometryCollection|Polygon|MultiPolygon|LineString|MultiLineString|Point|MultiPoint)"/;
const ROOMPLAN_ROOT = /"(?:walls|rooms)"\s*:/;
const ROOMPLAN_PART = /"(?:doors|objects|transform|windows|floors|dimensions)"\s*:/;
const SNIFF_CHARS = 4096;

function sniffContent(head: string): FloorFormat {
  const text = head
    .slice(0, SNIFF_CHARS)
    .replace(/^\uFEFF/, '')
    .trimStart();
  if (/^0[ \t]*\r?\n[ \t]*SECTION/.test(text)) return 'dxf';
  if (text.startsWith('%PDF-')) return 'pdf';
  if (text.startsWith('<') && /<svg[\s>]/i.test(text)) return 'svg';
  if (text.startsWith('{') || text.startsWith('[')) {
    if (GEOJSON_TYPE.test(text)) return 'geojson';
    if (ROOMPLAN_ROOT.test(text) && ROOMPLAN_PART.test(text)) return 'roomplan';
  }
  return 'unknown';
}

export function sniffFloorFormat(name: string, head: string): FloorFormat {
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
  return Object.hasOwn(BY_EXTENSION, ext) ? BY_EXTENSION[ext] : sniffContent(head);
}
