// A drag on empty floor with Shift (or Ctrl, Cmd) held draws a rectangle and selects the pieces whose middle lies inside it, added to what is selected. The camera is held still meanwhile.
import { Vector3 } from 'three';
import { pickIndex } from '@/features/plan-editor/domain/pick-index.utils';
import { selectMany, setMarquee } from '@/features/plan-editor/application/multi-select.store';
import { controls, rel, type Ctx } from './controller-ctx.utils';

const MARQUEE_MIN_PX = 4;
const v = new Vector3();

/** Shift, Ctrl or Cmd: the keys that add to a selection. */
export const addsToSelection = (e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) =>
  e.shiftKey || e.ctrlKey || e.metaKey;

export function beginMarquee(c: Ctx, e: PointerEvent) {
  c.marquee = { sx: e.clientX, sy: e.clientY, started: false };
  const ctl = controls(c);
  if (ctl) ctl.enabled = false;
}

/** Follow the pointer: the rectangle shows once the drag is longer than a click. */
export function moveMarquee(c: Ctx, e: PointerEvent) {
  const m = c.marquee;
  if (!m) return;
  if (!m.started && Math.hypot(e.clientX - m.sx, e.clientY - m.sy) < MARQUEE_MIN_PX) return;
  m.started = true;
  const a = rel(c, { clientX: m.sx, clientY: m.sy });
  const b = rel(c, e);
  setMarquee({
    x0: Math.min(a.x, b.x),
    y0: Math.min(a.y, b.y),
    x1: Math.max(a.x, b.x),
    y1: Math.max(a.y, b.y),
  });
}

/** Let go: select what is inside. Returns true when it was a rectangle (not just a click on empty floor). */
export function endMarquee(c: Ctx, e: PointerEvent | null): boolean {
  const m = c.marquee;
  if (!m) return false;
  c.marquee = null;
  const ctl = controls(c);
  if (ctl) ctl.enabled = true;
  setMarquee(null);
  if (!e || !m.started) return false;
  const a = rel(c, { clientX: m.sx, clientY: m.sy });
  const b = rel(c, e);
  const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
  const [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
  const { camera, size } = c.get();
  const inside: string[] = [];
  for (const p of pickIndex.entries) {
    if (p.locked || p.dot) continue;
    v.set(p.x, (p.base + p.top) / 2, p.z).project(camera);
    const px = (v.x * 0.5 + 0.5) * size.width;
    const py = (-v.y * 0.5 + 0.5) * size.height;
    if (px >= x0 && px <= x1 && py >= y0 && py <= y1) inside.push(p.id);
  }
  selectMany(inside, true);
  return true;
}
