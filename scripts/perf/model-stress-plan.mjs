#!/usr/bin/env node
// Builds a stress plan for the model benchmark (docs/performance-runtime.md, "Many models") inside a COPY of the database: never point it at data/.
//
//   sqlite3 -readonly data/housey.db "VACUUM INTO '/tmp/stress.db'"
//   node scripts/perf/model-stress-plan.mjs --db /tmp/stress.db --variant copies|rooms
//
// copies: the working plan plus 10 rooms of 6 x 6 m south of it, each holding one copy of every imported model the plan already uses (120 copies of 12 models).
// rooms:  the working plan plus 50 rooms of 5 x 5 m (a 10 x 5 grid) holding 229 more items, a mix of the same imported models and plain catalog pieces (400 items in all).
// Sizes come from the plan's own items of that kind, so every kind is one the catalog and My pieces already know.
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]]] : a), []),
);
const dbPath = resolve(String(args.db ?? ''));
if (!args.db || dbPath.includes('/data/')) {
  console.error('usage: --db <a COPY of the database in /tmp> --variant copies|rooms');
  process.exit(2);
}
const variant = String(args.variant ?? 'copies');

const db = new DatabaseSync(dbPath);
const row = db.prepare('select id, json from plans where active = 1 order by id limit 1').get();
const plan = JSON.parse(row.json);

let n = 0;
const id = () => `st${(n++).toString(36).padStart(6, '0')}`;
const sizeOf = new Map();
for (const it of plan.items)
  if (!sizeOf.has(it.kind)) sizeOf.set(it.kind, { w: it.w, d: it.d, h: it.h });
const models = [...sizeOf.keys()].filter((k) => k.startsWith('my_'));
const plain = [
  'kt_dining_chair_dark',
  'bd_nightstand',
  'bd_rug_dark',
  'of_alex_drawers_tall',
  'eket_open_35',
  'lv_hall_bench_pad_c',
  'lv_shoe_cabinet_oak',
].filter((k) => sizeOf.has(k));

const walls = new Map();
const wall = (ax, ay, bx, by) => {
  const key = [ax, ay, bx, by].join(',');
  if (!walls.has(key))
    walls.set(key, {
      id: id(),
      a: { x: ax, y: ay },
      b: { x: bx, y: by },
      style: 'paint',
      color: '#f4f1ea',
      styleB: 'plaster',
    });
};
const room = (x, y, side, name) => {
  plan.rooms.push({ id: id(), name, x, y, w: side, h: side, floor: 'wood', color: '#d8bf94' });
  wall(x, y, x + side, y);
  wall(x + side, y, x + side, y + side);
  wall(x + side, y + side, x, y + side);
  wall(x, y + side, x, y);
};
const put = (kind, x, y, rot = 0) => {
  const s = sizeOf.get(kind);
  plan.items.push({ id: id(), kind, x, y, rot, w: s.w, d: s.d, h: s.h, elev: 0 });
};

if (variant === 'copies') {
  for (let r = 0; r < 10; r++) {
    const ox = (r % 5) * 6.2;
    const oy = 10 + Math.floor(r / 5) * 6.2;
    room(ox, oy, 6, `Stress ${r + 1}`);
    models.forEach((k, i) =>
      put(k, ox + 1 + (i % 4) * 1.4, oy + 1 + Math.floor(i / 4) * 1.6, (i * 90) % 360),
    );
  }
} else {
  const per = [4, 5, 5, 5, 5];
  for (let r = 0; r < 50; r++) {
    const ox = (r % 10) * 5.2;
    const oy = 10 + Math.floor(r / 10) * 5.2;
    room(ox, oy, 5, `Room ${r + 1}`);
    for (let i = 0; i < per[r % 5]; i++) {
      const kind = i < 2 ? models[(r * 2 + i) % models.length] : plain[(r + i) % plain.length];
      put(kind, ox + 1.2 + (i % 3) * 1.4, oy + 1.2 + Math.floor(i / 3) * 1.6, (r * 45) % 360);
    }
  }
}
plan.walls.push(...walls.values());
const json = JSON.stringify(plan);
db.prepare('update plans set json = ?, bytes = ? where id = ?').run(json, json.length, row.id);
console.log(
  `${variant}: ${plan.items.length} items (${plan.items.filter((i) => i.kind.startsWith('my_')).length} imported), ${plan.rooms.length} rooms, ${plan.walls.length} walls; models: ${models.length}`,
);
