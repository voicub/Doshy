import { describe, expect, it } from 'vitest';
import { MAX_WALLS, type ParsedFloor } from '@/features/floor-import/domain/floor-import.model';
import { parseSvg, svgLooksVector } from '@/features/floor-import/domain/svg-parse.utils';
import { flatSvg, svgDoc } from './dxf-svg.fixture';

function read(text: string): ParsedFloor {
  const r = parseSvg(text);
  if (!r.ok) throw new Error(r.message);
  return r.parsed;
}

const line = (x1: number, y1: number, x2: number, y2: number) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
const walls = (inner: string, attrs?: string) => read(svgDoc(inner, attrs)).measured.walls;

describe('parseSvg: a flat', () => {
  const p = read(flatSvg());

  it('reads the unit from width and scales user units to it, without flipping y', () => {
    expect(p.source).toBe('svg');
    expect(p.unit).toBe('m');
    expect(p.notes).toEqual([]);
    expect(p.measured.walls[0]).toMatchObject({
      a: { x: 0, y: 0 },
      b: { x: 4, y: 0 },
      layer: 'Walls',
    });
    expect(p.measured.walls[1].b).toEqual({ x: 4, y: 3 });
  });

  it('takes the outline of every shape and counts walls per group', () => {
    expect(p.layers).toEqual([
      { name: 'Walls', walls: 12 },
      { name: 'Doors', walls: 1 },
    ]);
  });
});

describe('parseSvg: units', () => {
  it('uses the unit suffix with no viewBox as is', () => {
    const p = read(svgDoc(line(0, 0, 5, 0), 'width="210mm" height="297mm"'));
    expect(p.unit).toBe('mm');
    expect(p.measured.walls[0].b.x).toBe(5);
  });

  it('assumes pixels and says so when the file gives no size', () => {
    const p = read(svgDoc(line(0, 0, 5, 0), 'viewBox="0 0 100 100"'));
    expect(p.unit).toBe('px');
    expect(p.notes[0]).toContain('pixels were assumed');
    expect(read(svgDoc(line(0, 0, 5, 0), '')).unit).toBe('px');
  });

  it('leaves the unit open for points', () => {
    const p = read(svgDoc(line(0, 0, 5, 0), 'width="595pt" height="842pt"'));
    expect(p.unit).toBeNull();
    expect(p.notes[0]).toContain('points');
  });
});

describe('parseSvg: transforms', () => {
  it('composes nested translate and scale', () => {
    const [w] = walls(
      `<g transform="translate(10 20)"><g transform="scale(2)">${line(0, 0, 5, 0)}</g></g>`,
      '',
    );
    expect(w.a).toEqual({ x: 10, y: 20 });
    expect(w.b).toEqual({ x: 20, y: 20 });
  });

  it('turns by rotate about a centre', () => {
    const [w] = walls(`<g transform="rotate(90 10 10)">${line(10, 10, 20, 10)}</g>`, '');
    expect(w.a.x).toBeCloseTo(10);
    expect(w.b.x).toBeCloseTo(10);
    expect(w.b.y).toBeCloseTo(20);
  });

  it('handles matrix, skew and a list in one attribute', () => {
    const [m] = walls(`<g transform="matrix(1 0 0 1 5 6)">${line(0, 0, 1, 0)}</g>`, '');
    expect(m.a).toEqual({ x: 5, y: 6 });
    const [s] = walls(`<g transform="translate(1,1) skewX(45)">${line(0, 1, 0, 2)}</g>`, '');
    expect(s.a.x).toBeCloseTo(2);
  });

  it('ignores a malformed transform', () => {
    expect(walls(`<g transform="rotate(abc)">${line(0, 0, 1, 0)}</g>`, '')[0].b).toEqual({
      x: 1,
      y: 0,
    });
  });
});

describe('parseSvg: shapes', () => {
  it('reads rect, polygon, polyline', () => {
    expect(walls('<rect x="1" y="1" width="4" height="2"/>', '')).toHaveLength(4);
    expect(walls('<polygon points="0,0 4,0 4,4"/>', '')).toHaveLength(3);
    expect(walls('<polyline points="0,0 4,0 4,4"/>', '')).toHaveLength(2);
    expect(walls('<rect width="0" height="5"/>' + line(0, 0, 1, 0), '')).toHaveLength(1);
  });

  it('reads relative commands, implicit line-to and close', () => {
    const w = walls('<path d="m10 10 20 0 0 20z"/>', '');
    expect(w.map((s) => [s.a.x, s.a.y, s.b.x, s.b.y])).toEqual([
      [10, 10, 30, 10],
      [30, 10, 30, 30],
      [30, 30, 10, 10],
    ]);
  });

  it('reads H, V and compact numbers', () => {
    const w = walls('<path d="M0 0H1.5.5V-2e0"/>', '');
    expect(w.map((s) => s.b)).toEqual([
      { x: 1.5, y: 0 },
      { x: 0.5, y: 0 },
      { x: 0.5, y: -2 },
    ]);
  });

  it('flattens curves into at most 16 pieces and notes them', () => {
    const p = read(svgDoc('<path d="M0 0C0 10 10 10 10 0"/><path d="M0 0Q5 5 10 0"/>', ''));
    expect(p.measured.walls.length).toBeLessThanOrEqual(32);
    expect(p.measured.walls.length).toBeGreaterThan(8);
    expect(p.notes).toContain('2 curves were drawn as straight pieces.');
    const last = p.measured.walls[15].b;
    expect(last.x).toBeCloseTo(10);
    expect(last.y).toBeCloseTo(0);
  });

  it('flattens elliptical arcs on the circle, including packed flags', () => {
    for (const d of ['M0 0A50 50 0 0 1 100 0', 'M0 0a50 50 0 01100 0']) {
      const w = walls(`<path d="${d}"/>`, '');
      expect(w.length).toBe(8);
      for (const s of w) expect(Math.hypot(s.b.x - 50, s.b.y)).toBeCloseTo(50);
      expect(w[3].b.y).toBeLessThan(0);
    }
    const flipped = walls('<path d="M0 0A50 50 0 0 0 100 0"/>', '');
    expect(flipped[3].b.y).toBeGreaterThan(0);
  });

  it('stops quietly at broken path data and keeps what was read', () => {
    expect(walls('<path d="M0 0L5 0 L oops L9 9"/>', '')).toHaveLength(1);
  });

  it('skips circles and ellipses with a note, and reused symbols', () => {
    const p = read(
      svgDoc(
        `${line(0, 0, 1, 0)}<circle cx="1" cy="1" r="1"/><ellipse cx="1" cy="1" rx="1" ry="2"/><use href="#a"/>`,
        '',
      ),
    );
    expect(p.notes).toContain('2 circles and ellipses were skipped.');
    expect(p.notes).toContain('1 reused symbols were skipped.');
  });
});

describe('parseSvg: structure', () => {
  it('ignores defs, symbols, clip paths, styles, text and hidden subtrees', () => {
    const p = read(
      svgDoc(
        `<defs><path d="M0 0L9 9"/></defs><symbol><line x1="0" y1="0" x2="9" y2="9"/></symbol><clipPath id="c"><rect width="5" height="5"/></clipPath>
         <style>a > b { fill: red }</style><text><tspan>x</tspan></text><g display="none">${line(0, 0, 8, 8)}</g><g style="display: none">${line(0, 0, 7, 7)}</g>${line(0, 0, 1, 0)}`,
        '',
      ),
    );
    expect(p.measured.walls).toHaveLength(1);
  });

  it('uses the nearest ancestor group name as the layer, falling back to Drawing', () => {
    const p = read(
      svgDoc(
        `${line(0, 0, 1, 0)}<g id="outer"><g id="inner">${line(0, 0, 2, 0)}</g>${line(0, 0, 3, 0)}<g>${line(0, 0, 4, 0)}</g></g>`,
        '',
      ),
    );
    expect(p.layers).toEqual([
      { name: 'Drawing', walls: 1 },
      { name: 'inner', walls: 1 },
      { name: 'outer', walls: 2 },
    ]);
  });

  it('survives comments, CDATA, processing instructions and a > inside quotes', () => {
    const text = svgDoc(
      `<!-- <line x1="0" y1="0" x2="9" y2="9"/> --><![CDATA[<line x1="0" y1="0" x2="8" y2="8"/>]]><g data-x="a > b" id='q'>${line(0, 0, 1, 0)}</g>`,
      '',
    );
    const p = read(text);
    expect(p.measured.walls).toHaveLength(1);
    expect(p.layers[0].name).toBe('q');
  });
});

describe('parseSvg: untrusted input', () => {
  it('refuses entity declarations (entity expansion)', () => {
    const bomb =
      '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;&a;">]><svg><path d="M0 0L1 1"/></svg>';
    expect(parseSvg(bomb)).toEqual({ ok: false, message: expect.stringContaining('not safe') });
    expect(parseSvg('<!DOCTYPE svg [ ]><svg><line x2="1"/></svg>').ok).toBe(false);
  });

  it('accepts a plain DOCTYPE', () => {
    const text =
      '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg><line x2="5"/></svg>';
    expect(parseSvg(text).ok).toBe(true);
  });

  it('never throws on empty, binary or truncated text, and says nothing was found', () => {
    for (const bad of [
      '',
      'hello',
      '\u0000\u0001'.repeat(2000),
      '<svg><path d="M0 0L',
      '<svg><line x1="1" x2=',
      '<' + 'a'.repeat(50000),
    ]) {
      expect(() => parseSvg(bad)).not.toThrow();
    }
    expect(parseSvg('')).toEqual({
      ok: false,
      message: expect.stringContaining('No lines or shapes'),
    });
    expect(parseSvg(svgDoc('<circle r="3"/>'))).toEqual({
      ok: false,
      message: expect.stringContaining('No lines or shapes'),
    });
  });

  it('keeps shapes read before the file was cut off', () => {
    const p = read(`<svg>${line(0, 0, 5, 0)}<path d="M0 0L9 9`);
    expect(p.measured.walls).toHaveLength(1);
  });

  it('refuses too much nesting', () => {
    const deep = '<g>'.repeat(70) + line(0, 0, 1, 0) + '</g>'.repeat(70);
    expect(parseSvg(svgDoc(deep))).toEqual({
      ok: false,
      message: expect.stringContaining('nested too deeply'),
    });
    const ok = '<g>'.repeat(40) + line(0, 0, 1, 0) + '</g>'.repeat(40);
    expect(parseSvg(svgDoc(ok)).ok).toBe(true);
  });

  it('refuses too many lines', () => {
    const many =
      '<path d="' +
      Array.from({ length: MAX_WALLS + 1 }, (_, i) => `M${i} 0L${i} 1`).join('') +
      '"/>';
    expect(parseSvg(svgDoc(many, ''))).toEqual({
      ok: false,
      message: expect.stringContaining(`over ${MAX_WALLS}`),
    });
  });

  it('refuses more than 2 MB of path data', () => {
    const big = `<path d="M0 0${'l1 1 '.repeat(450000)}"/>`;
    expect(parseSvg(svgDoc(big, '')).ok).toBe(false);
  });

  it('does not let an attribute named like an object key pollute anything', () => {
    parseSvg(svgDoc('<g __proto__="x" constructor="y" id="z"><line x2="1"/></g>', ''));
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });
});

describe('svgLooksVector', () => {
  it('is true for lines, polylines, polygons, rects and paths', () => {
    for (const tag of [
      '<line x2="1"/>',
      '<polyline points="0,0 1,1"/>',
      '<polygon points="0,0 1,1 2,0"/>',
      '<rect width="1" height="1"/>',
      '<path d="M0 0"/>',
    ]) {
      expect(svgLooksVector(svgDoc(tag))).toBe(true);
    }
  });

  it('is false for a picture or an empty file', () => {
    expect(svgLooksVector(svgDoc('<image href="data:image/png;base64,AAAA"/>'))).toBe(false);
    expect(svgLooksVector('')).toBe(false);
  });
});
