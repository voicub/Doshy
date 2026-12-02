// Synthetic DXF and SVG text for the parser tests: a small flat of three rooms (millimetres) with a door and a window.
type Pair = readonly [number, string | number];
export type Pairs = Pair[];

export const dxf = (...pairs: Pair[]): string =>
  pairs.map(([c, v]) => `${c}\n${v}`).join('\n') + '\n';

export const section = (name: string, ...body: Pair[]): Pair[] => [
  [0, 'SECTION'],
  [2, name],
  ...body,
  [0, 'ENDSEC'],
];

export const header = (insunits: number): Pair[] =>
  section('HEADER', [9, '$INSUNITS'], [70, insunits]);

export const lwRect = (layer: string, x0: number, y0: number, x1: number, y1: number): Pair[] => [
  [0, 'LWPOLYLINE'],
  [8, layer],
  [90, 4],
  [70, 1],
  [10, x0],
  [20, y0],
  [10, x1],
  [20, y0],
  [10, x1],
  [20, y1],
  [10, x0],
  [20, y1],
];

export const line = (layer: string, x0: number, y0: number, x1: number, y1: number): Pair[] => [
  [0, 'LINE'],
  [8, layer],
  [10, x0],
  [20, y0],
  [11, x1],
  [21, y1],
];

export const block = (name: string, base: [number, number], ...ents: Pair[][]): Pair[] => [
  [0, 'BLOCK'],
  [8, '0'],
  [2, name],
  [10, base[0]],
  [20, base[1]],
  ...ents.flat(),
  [0, 'ENDBLK'],
];

export const insert = (
  name: string,
  layer: string,
  x: number,
  y: number,
  rot = 0,
  sx = 1,
  sy = 1,
): Pair[] => [
  [0, 'INSERT'],
  [8, layer],
  [2, name],
  [10, x],
  [20, y],
  [41, sx],
  [42, sy],
  [50, rot],
];

const doorBlock = block('DOOR900', [0, 0], line('0', 0, 0, 900, 0), [
  [0, 'ARC'],
  [8, '0'],
  [10, 0],
  [20, 0],
  [40, 900],
  [50, 0],
  [51, 90],
]);
const windowBlock = block(
  'WINDOW1200',
  [0, 0],
  line('0', 0, 0, 1200, 0),
  line('0', 0, 100, 1200, 100),
);

/** Rooms A (0..4000 x 0..3000), B (4000..7000 x 0..3000), C (0..7000 x 3000..5000); a door and a window in room A's walls. */
export const flatDxf = (): string =>
  dxf(
    ...header(4),
    ...section('BLOCKS', ...doorBlock, ...windowBlock),
    ...section(
      'ENTITIES',
      ...lwRect('WALLS', 0, 0, 4000, 3000),
      ...lwRect('WALLS', 4000, 0, 7000, 3000),
      ...lwRect('WALLS', 0, 3000, 7000, 5000),
      ...insert('DOOR900', 'A-DOOR', 1000, 3000),
      ...insert('WINDOW1200', 'A-GLAZ', 1500, 0, 90),
    ),
    [0, 'EOF'],
  );

export const svgDoc = (
  inner: string,
  attrs = 'width="20m" height="10m" viewBox="0 0 2000 1000"',
): string =>
  `<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${inner}</svg>`;

export const flatSvg = (): string =>
  svgDoc(
    `<g id="Walls">
      <rect x="0" y="0" width="400" height="300"/>
      <path d="M400 0 H700 V300 H400 Z"/>
      <polyline points="0,300 700,300 700,500 0,500 0,300"/>
    </g>
    <g id="Doors"><line x1="100" y1="300" x2="190" y2="300"/></g>`,
  );
