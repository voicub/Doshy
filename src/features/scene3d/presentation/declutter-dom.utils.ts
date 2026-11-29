import type { Anchor, Result } from '@/features/scene3d/domain/declutter.utils';
import { clamp } from '@/core/utils/math-util.utils';
import { FAN_Z, LEADER_SLACK } from '@/features/scene3d/domain/declutter-marker.constants';
import {
  clusterEl,
  clusterEls,
  entries,
  ui,
  type Entry,
  type Leader,
} from './declutter-markers.registry';

const num = (v: number) => v.toFixed(1);

function drawLeader(
  l: Leader,
  ax: number,
  ay: number,
  cx: number,
  cy: number,
  w: number,
  h: number,
) {
  const nx = clamp(ax, cx - w / 2, cx + w / 2);
  const ny = clamp(ay, cy - h / 2, cy + h / 2);
  if (Math.abs(nx - ax) < LEADER_SLACK && Math.abs(ny - ay) < LEADER_SLACK)
    return void (l.g.style.display = 'none');
  l.g.style.display = '';
  l.line.setAttribute('x1', num(ax));
  l.line.setAttribute('y1', num(ay));
  l.line.setAttribute('x2', num(nx));
  l.line.setAttribute('y2', num(ny));
  l.dot.setAttribute('cx', num(ax));
  l.dot.setAttribute('cy', num(ay));
}

/** Writes each placed label's smoothed offset and classes to the DOM (only what changed); true while any slide is still settling. */
export function placeAnchors(items: Entry[], anch: Anchor[], res: Result, k: number): boolean {
  let settling = false;
  for (let i = 0; i < anch.length; i++) {
    const a = anch[i];
    const e = items[i];
    const p = res.placed.get(a.id);
    if (!p) {
      e.seen = false; // folded into a closed cluster
      continue;
    }
    if (!e.vis) ((e.sx = p.dx), (e.sy = p.dy));
    else {
      e.sx += (p.dx - e.sx) * k;
      e.sy += (p.dy - e.sy) * k;
      if (Math.abs(p.dx - e.sx) > 0.05 || Math.abs(p.dy - e.sy) > 0.05) settling = true;
    }
    const x = a.x + e.sx;
    const y = a.y + e.sy;
    const style = e.host.style;
    if (!(Math.abs(x - e.tx) <= 0.05 && Math.abs(y - e.ty) <= 0.05)) {
      ((e.tx = x), (e.ty = y));
      style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    }
    const z = p.fan ? FAN_Z : a.priority;
    if (z !== e.z) ((e.z = z), (style.zIndex = String(z)));
    if (!e.vis) ((e.vis = true), (style.visibility = 'visible'));
    const lead = p.leader;
    if (lead !== e.cLead) ((e.cLead = lead), e.host.classList.toggle('dc-lead', lead));
    if (lead)
      drawLeader(e, p.lx, p.ly, x, y, p.fan ? (a.fw ?? a.w) : a.w, p.fan ? (a.fh ?? a.h) : a.h);
    else if (e.g.style.display !== 'none') e.g.style.display = 'none';
    if (p.fan !== e.cFan) ((e.cFan = !!p.fan), e.host.classList.toggle('dc-fan', !!p.fan));
    const dot = e.cDot && !p.fan; // a fanned-out sensor shows in full: that is the point of opening the pile
    if (dot !== e.aDot) ((e.aDot = dot), e.host.classList.toggle('dc-dot', dot));
    if (e.cOpen !== e.aOpen) ((e.aOpen = e.cOpen), e.host.classList.toggle('dc-open', e.cOpen));
  }
  return settling;
}

/** Labels that were shown last frame but are not placed now: hidden. */
export function hideUnplaced() {
  for (const e of entries) {
    if (e.seen || !e.vis) continue;
    e.vis = false;
    e.host.style.visibility = 'hidden';
    e.g.style.display = 'none';
  }
}

/** Syncs the "+N" cluster buttons with the engine's clusters (creates, moves, retires); true when one is fanned open. */
export function syncClusters(layer: HTMLElement, clusters: Result['clusters']): boolean {
  let fanned = false;
  for (const el of clusterEls.values()) el.live = false;
  for (const c of clusters) {
    const el = clusterEl(layer, c.key);
    el.live = true;
    const x = c.x + c.dx;
    const y = c.y + c.dy;
    if (!(Math.abs(x - el.tx) <= 0.05 && Math.abs(y - el.ty) <= 0.05)) {
      ((el.tx = x), (el.ty = y));
      el.btn.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%)`;
    }
    if (el.n !== c.count) {
      el.n = c.count;
      el.btn.textContent = `+${c.count}`;
      el.btn.setAttribute('aria-label', `${c.count} devices bunched here. Show them`);
    }
    if (el.open !== c.open) {
      el.open = c.open;
      el.btn.setAttribute('aria-expanded', String(c.open));
    }
    el.btn.style.zIndex = String(c.open ? FAN_Z + 1 : c.priority);
    fanned ||= c.open;
    if (c.leader) drawLeader(el, c.ax, c.ay, x, y, c.w, c.h);
    else el.g.style.display = 'none';
  }
  for (const [key, c] of clusterEls) {
    if (c.live) continue;
    c.btn.remove();
    c.g.remove();
    clusterEls.delete(key);
    if (ui.expanded === key) ui.expanded = null;
  }
  return fanned;
}

/** Puts the engine's layout on screen: the placed labels, the cluster buttons and the fanned flag; true while a slide is still settling. */
export function showLayout(
  layer: HTMLElement,
  items: Entry[],
  anch: Anchor[],
  res: Result,
  k: number,
): boolean {
  const settling = placeAnchors(items, anch, res, k);
  hideUnplaced();
  layer.classList.toggle('dc-fanned', syncClusters(layer, res.clusters));
  return settling;
}
