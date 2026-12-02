import { describe, expect, it } from 'vitest';
import { MAX_WALLS, type ParsedFloor } from '@/features/floor-import/domain/floor-import.model';
import { parseDxf } from '@/features/floor-import/domain/dxf-parse.utils';
import {
  block,
  dxf,
  flatDxf,
  header,
  insert,
  line,
  lwRect,
  section,
  type Pairs,
} from './dxf-svg.fixture';

function read(text: string): ParsedFloor {
  const r = parseDxf(text);
  if (!r.ok) throw new Error(r.message);
  return r.parsed;
}

const entities = (...ents: Pairs[]) => dxf(...section('ENTITIES', ...ents.flat()), [0, 'EOF']);

// Built as one string: spreading tens of thousands of pairs into a call would overflow the stack.
const manyLines = (n: number) =>
  '0\nSECTION\n2\nENTITIES\n' +
  Array.from({ length: n }, (_, i) => `0\nLINE\n8\nW\n10\n${i}\n20\n0\n11\n${i}\n21\n1\n`).join(
    '',
  ) +
  '0\nENDSEC\n0\nEOF\n';

describe('parseDxf: a flat', () => {
  const p = read(flatDxf());

  it('reads the unit and flips y to the plan axes', () => {
    expect(p.source).toBe('dxf');
    expect(p.unit).toBe('mm');
    const ys = p.measured.walls.flatMap((w) => [w.a.y, w.b.y]);
    expect(Math.max(...ys)).toBe(0);
    expect(Math.min(...ys)).toBe(-5000);
  });

  it('turns each rectangle into four walls on its layer and counts them', () => {
    expect(p.measured.walls).toHaveLength(12);
    expect(p.layers).toEqual([{ name: 'WALLS', walls: 12 }]);
  });

  it('finds the door and the window with width, centre and angle, without drawing their blocks as walls', () => {
    const [door, win] = p.measured.openings;
    expect(door).toMatchObject({ type: 'door', width: 900, layer: 'A-DOOR' });
    expect(door.at.x).toBeCloseTo(1450);
    expect(door.at.y).toBeCloseTo(-3450);
    expect(door.angle).toBeCloseTo(0);
    expect(win).toMatchObject({ type: 'window', width: 1200 });
    expect(win.at.x).toBeCloseTo(1450);
    expect(win.at.y).toBeCloseTo(-600);
    expect(win.angle).toBeCloseTo(-Math.PI / 2);
  });
});

describe('parseDxf: units and text format', () => {
  it('reports no unit when the file does not say', () => {
    expect(read(entities(line('W', 0, 0, 10, 0))).unit).toBeNull();
    expect(
      read(dxf(...header(0), ...section('ENTITIES', ...line('W', 0, 0, 10, 0)))).unit,
    ).toBeNull();
  });

  it('maps INSUNITS codes', () => {
    const unit = (code: number) =>
      read(dxf(...header(code), ...section('ENTITIES', ...line('W', 0, 0, 10, 0)))).unit;
    expect([unit(1), unit(2), unit(5), unit(6)]).toEqual(['in', 'ft', 'cm', 'm']);
  });

  it('tolerates CRLF, padding and blank trailing lines', () => {
    const text =
      flatDxf()
        .split('\n')
        .map((l) => `  ${l}  `)
        .join('\r\n') + '\r\n\r\n';
    expect(read(text).measured.walls).toHaveLength(12);
  });

  it('explains a binary DXF', () => {
    const r = parseDxf('AutoCAD Binary DXF\r\n\x1a\x00rest');
    expect(r).toEqual({ ok: false, message: expect.stringContaining('save it as an ASCII DXF') });
  });

  it('never throws on empty, text, binary or truncated input', () => {
    for (const bad of [
      '',
      'hello world',
      '\u0000\u0001\u0002'.repeat(500),
      flatDxf().slice(0, 300),
    ]) {
      expect(() => parseDxf(bad)).not.toThrow();
    }
    expect(parseDxf('hello').ok).toBe(false);
    expect(parseDxf('').ok).toBe(false);
  });

  it('says so when no lines exist', () => {
    const r = parseDxf(
      entities([
        [0, 'TEXT'],
        [8, 'T'],
        [10, 0],
        [20, 0],
      ]),
    );
    expect(r).toEqual({ ok: false, message: expect.stringContaining('No lines were found') });
  });
});

describe('parseDxf: shapes', () => {
  it('reads an arc whose end angle is below its start (counter-clockwise, then y flipped)', () => {
    const p = read(
      entities([
        [0, 'ARC'],
        [8, 'W'],
        [10, 0],
        [20, 0],
        [40, 1000],
        [50, 350],
        [51, 10],
      ]),
    );
    const { walls } = p.measured;
    expect(walls).toHaveLength(2);
    expect(walls[0].a.x).toBeCloseTo(1000 * Math.cos((350 * Math.PI) / 180));
    expect(walls[0].a.y).toBeCloseTo(1000 * Math.sin((10 * Math.PI) / 180));
    expect(walls[1].b.y).toBeCloseTo(-1000 * Math.sin((10 * Math.PI) / 180));
  });

  it('flattens a bulge into pieces on the arc', () => {
    const p = read(
      entities([
        [0, 'LWPOLYLINE'],
        [8, 'W'],
        [70, 0],
        [10, 0],
        [20, 0],
        [42, 1],
        [10, 1000],
        [20, 0],
      ]),
    );
    expect(p.measured.walls).toHaveLength(12);
    for (const w of p.measured.walls) expect(Math.hypot(w.a.x - 500, w.a.y)).toBeCloseTo(500);
  });

  it('reads an old style polyline with its closed flag', () => {
    const verts = [
      [0, 0],
      [100, 0],
      [100, 100],
    ].flatMap(
      ([x, y]) =>
        [
          [0, 'VERTEX'],
          [8, 'W'],
          [10, x],
          [20, y],
        ] as Pairs,
    );
    const p = read(
      entities(
        [
          [0, 'POLYLINE'],
          [8, 'W'],
          [70, 1],
        ],
        verts,
        [[0, 'SEQEND']],
      ),
    );
    expect(p.measured.walls).toHaveLength(3);
  });

  it('drops zero length segments', () => {
    expect(
      read(entities(line('W', 0, 0, 0, 0), line('W', 0, 0, 5, 0))).measured.walls,
    ).toHaveLength(1);
  });

  it('ignores paper space entities', () => {
    const paper: Pairs = [...line('W', 0, 0, 9, 9), [67, 1]];
    expect(read(entities(line('W', 0, 0, 5, 0), paper)).measured.walls).toHaveLength(1);
  });

  it('counts skipped curves, hatches and circles in single notes', () => {
    const p = read(
      entities(
        line('W', 0, 0, 5, 0),
        [
          [0, 'SPLINE'],
          [8, 'W'],
        ],
        [
          [0, 'HATCH'],
          [8, 'W'],
        ],
        [
          [0, 'CIRCLE'],
          [8, 'W'],
          [10, 0],
          [20, 0],
          [40, 5],
        ],
      ),
    );
    expect(p.notes).toEqual([
      '2 curves, hatches and labels were skipped.',
      '1 circles were skipped.',
    ]);
  });
});

describe('parseDxf: layers', () => {
  it('skips frozen and switched off layers', () => {
    const tables = section(
      'TABLES',
      [0, 'TABLE'],
      [2, 'LAYER'],
      [0, 'LAYER'],
      [2, 'FROZEN'],
      [70, 1],
      [62, 7],
      [0, 'LAYER'],
      [2, 'OFF'],
      [70, 0],
      [62, -7],
      [0, 'LAYER'],
      [2, 'WALLS'],
      [70, 0],
      [62, 7],
      [0, 'ENDTAB'],
    );
    const text = dxf(
      ...tables,
      ...section(
        'ENTITIES',
        ...line('FROZEN', 0, 0, 5, 0),
        ...line('OFF', 0, 0, 6, 0),
        ...line('WALLS', 0, 0, 7, 0),
      ),
    );
    expect(read(text).layers).toEqual([{ name: 'WALLS', walls: 1 }]);
  });

  it('names up to three layers that look like furniture or dimensions', () => {
    const p = read(
      entities(
        line('WALLS', 0, 0, 5, 0),
        line('DIMENSIONS', 0, 0, 5, 1),
        line('Furniture', 0, 0, 5, 2),
        line('HATCH-1', 0, 0, 5, 3),
        line('GRID', 0, 0, 5, 4),
        line('TEXT', 0, 0, 5, 5),
      ),
    );
    const note = p.notes.find((n) => n.includes('furniture'));
    expect(note).toContain('DIMENSIONS, Furniture, HATCH-1');
    expect(note).not.toContain('GRID');
    expect(p.layers).toHaveLength(6);
  });
});

describe('parseDxf: blocks', () => {
  const room = block('ROOM', [0, 0], line('0', 0, 0, 1000, 0));
  const withBlocks = (...ents: Pairs[]) =>
    dxf(...section('BLOCKS', ...room), ...section('ENTITIES', ...ents.flat()));

  it('applies scale, rotation and move to an expanded block and inherits the insert layer', () => {
    const [w] = read(withBlocks(insert('ROOM', 'WALLS', 100, 100, 90, 2, 2))).measured.walls;
    expect(w.layer).toBe('WALLS');
    expect([w.a.x, w.a.y]).toEqual([100, -100]);
    expect(w.b.x).toBeCloseTo(100);
    expect(w.b.y).toBeCloseTo(-2100);
  });

  it('mirrors on a negative scale', () => {
    const [w] = read(withBlocks(insert('ROOM', 'W', 100, 100, 0, -1, 1))).measured.walls;
    expect([w.a.x, w.b.x]).toEqual([100, -900]);
  });

  it('expands nested blocks up to the depth limit', () => {
    const chain = [1, 2, 3, 4, 5].flatMap((n) =>
      block(`B${n}`, [0, 0], n === 5 ? line('0', 0, 0, 1, 0) : insert(`B${n + 1}`, '0', 10, 0)),
    );
    const draw = (name: string) =>
      dxf(...section('BLOCKS', ...chain), ...section('ENTITIES', ...insert(name, 'W', 0, 0)));
    expect(read(draw('B3')).measured.walls).toHaveLength(1);
    expect(parseDxf(draw('B1')).ok).toBe(false);
  });

  it('ignores system blocks and unknown blocks, and survives a self-inserting block', () => {
    const loop = block('LOOP', [0, 0], line('0', 0, 0, 1, 0), insert('LOOP', '0', 1, 0));
    const text = dxf(
      ...section('BLOCKS', ...block('*D1', [0, 0], line('0', 0, 0, 9, 9)), ...loop),
      ...section(
        'ENTITIES',
        ...insert('*D1', 'W', 0, 0),
        ...insert('NOPE', 'W', 0, 0),
        ...insert('LOOP', 'W', 0, 0),
      ),
    );
    expect(read(text).measured.walls).toHaveLength(3);
  });
});

describe('parseDxf: caps', () => {
  it('refuses a drawing with too many lines', () => {
    const r = parseDxf(manyLines(MAX_WALLS + 1));
    expect(r).toEqual({ ok: false, message: expect.stringContaining(`over ${MAX_WALLS}`) });
  });

  it('accepts exactly the cap', () => {
    expect(read(manyLines(MAX_WALLS)).measured.walls).toHaveLength(MAX_WALLS);
  });

  it('keeps rectangles working next to bad numbers', () => {
    const bad: Pairs = [
      [0, 'LINE'],
      [8, 'W'],
      [10, 'abc'],
      [20, 'NaN'],
      [11, 5],
      [21, 5],
    ];
    expect(
      read(entities(bad, lwRect('W', 0, 0, 10, 10))).measured.walls.length,
    ).toBeGreaterThanOrEqual(4);
  });
});
