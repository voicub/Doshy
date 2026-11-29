declare global {
  interface Window {
    __declutter?: {
      avg: number;
      max: number;
      last: number;
      moving: number;
      engine: number;
      markers: number;
      zoom: number;
    };
  }
}

/** Dev-only frame cost of the update below (`window.__declutter`, ms): `avg` / `max` over the last 120 frames, `moving` = average of the frames where something moved (the idle ones skip the layout), `engine` = of those, the layout alone. */
const cost = {
  all: new Float32Array(120),
  mov: new Float32Array(120),
  eng: new Float32Array(120),
  i: 0,
  m: 0,
};
export function record(ms: number, count: number, zoom: number, moved: boolean, engineMs: number) {
  cost.all[cost.i++ % 120] = ms;
  if (moved) ((cost.mov[cost.m % 120] = ms), (cost.eng[cost.m++ % 120] = engineMs));
  const mean = (a: Float32Array, n: number) => {
    let s = 0;
    for (let k = 0; k < n; k++) s += a[k];
    return n ? s / n : 0;
  };
  const n = Math.min(cost.i, 120);
  const nm = Math.min(cost.m, 120);
  window.__declutter = {
    avg: mean(cost.all, n),
    max: Math.max(...cost.all.subarray(0, n)),
    last: ms,
    moving: mean(cost.mov, nm),
    engine: mean(cost.eng, nm),
    markers: count,
    zoom,
  };
}
