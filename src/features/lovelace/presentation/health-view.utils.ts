import { HEALTH_FOOTNOTE } from '@/features/lovelace/domain/health.adapter';
import { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import type { Variant } from '@/features/lovelace/domain/lovelace-health-config.utils';
import type { PersonView } from '@/features/lovelace/domain/lovelace-health-model.utils';
import type { TrendView } from '@/features/lovelace/domain/lovelace-health-trend.utils';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { artGradient, safeImageUrl } from '@/features/lovelace/domain/lovelace-media-player.utils';
import {
  metricAct,
  on,
  ringsHtml,
  sleepHtml,
  tilesHtml,
  trendsHtml,
} from '@/features/lovelace/presentation/health-plates.utils';

// The markup of doshy-health: a header per person, the body of the chosen variant, the footer line. Pure functions from the view model and the card context to HTML.

export type HealthModel = {
  people: PersonView[];
  variant: Variant;
  layout: 'row' | 'stack';
  /** `${person}|${metric}` -> the plot of that metric */
  trends: Readonly<Record<string, TrendView>>;
  history: 'loading' | 'ready' | 'failed';
  /** the card was set to hide values: each person has a Show / Hide button */
  revealable: boolean;
  failed: ReadonlySet<string>;
  /** goal text of the sleep ring, by person, for the sleep variant */
  sleepGoal: Readonly<Record<string, string>>;
};

type Cfg = Record<string, unknown>;

function avatar(ctx: CardContext, m: HealthModel, p: PersonView): string {
  if (!ctx.visible('avatar', p.id)) return '';
  const pic = p.picture ? safeImageUrl(p.picture) : '';
  const shown = pic && !m.failed.has(pic);
  const bg = shown ? '' : `background:${artGradient(p.name).css}`;
  return `<span ${ctx.at('avatar', 'hc-av', p.id, bg)} ${ctx.act('avatar', p.id)} aria-label="${esc(p.name)}">${shown ? `<img src="${esc(pic)}" alt="" decoding="async">` : esc(p.initials)}</span>`;
}

function revealButton(ctx: CardContext, m: HealthModel, p: PersonView): string {
  if (!m.revealable || !ctx.visible('reveal', p.id) || p.summary.found === 0) return '';
  const word = p.hidden ? 'Show values' : 'Hide values';
  return `<button type="button" ${ctx.at('reveal', 'hc-reveal', p.id)} data-reveal="${esc(p.id)}" aria-pressed="${p.hidden ? 'false' : 'true'}">${ctx.text('reveal', word, p.id)}</button>`;
}

function header(ctx: CardContext, cfg: Cfg, m: HealthModel, p: PersonView): string {
  const name =
    on(cfg, 'show_name') && ctx.visible('name', p.id)
      ? `<span ${ctx.at('name', 'hc-name', p.id)} ${ctx.act('name', p.id)}>${ctx.text('name', p.name, p.id)}</span>`
      : '';
  const act =
    p.activity && on(cfg, 'show_activity') && ctx.visible('activity', p.id)
      ? `<span ${ctx.at('activity', 'hc-act', p.id)}>${esc(p.activity.label)}</span>`
      : '';
  const fresh =
    p.fresh.text && on(cfg, 'show_freshness') && ctx.visible('freshness', p.id)
      ? `<span ${ctx.at('freshness', cx('hc-fresh', p.fresh.stale && 'stale'), p.id)}${p.fresh.stale ? ' title="This person\'s phone has not reported for a while"' : ''}>${esc(p.fresh.text)}</span>`
      : '';
  const who =
    name || act || fresh
      ? `<div class="hc-who">${name}<div class="hc-sub">${act}${fresh}</div></div>`
      : '<div class="hc-who"></div>';
  return `<div class="hc-head">${on(cfg, 'show_avatar') ? avatar(ctx, m, p) : ''}${who}${revealButton(ctx, m, p)}</div>`;
}

function emptyHtml(ctx: CardContext, title: string, lines: readonly string[], key: string): string {
  if (!ctx.visible('empty')) return '';
  return `<div ${ctx.at('empty', 'hc-empty')} data-key="${esc(key)}"><b>${esc(title)}</b>${lines.length ? `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}</div>`;
}

/** One line: avatar, a small steps ring, steps, heart rate. */
function compact(ctx: CardContext, cfg: Cfg, m: HealthModel, p: PersonView): string {
  const steps = p.byMetric.steps;
  const hr = p.byMetric.heart_rate;
  const ring = p.rings.find((r) => r.metric === 'steps');
  const mini = ring
    ? `<div class="hc-mini" aria-hidden="true"><svg viewBox="0 0 44 44"><circle class="hc-track" cx="22" cy="22" r="18"/><circle class="hc-arc" cx="22" cy="22" r="18" pathLength="100" style="--hc-off:${+(100 - ring.progress * 100).toFixed(2)};--dc-c:var(--dc-accent)"/></svg></div>`
    : '';
  const stat = (t: typeof steps, label: string): string =>
    t
      ? `<div class="hc-stat" ${metricAct(ctx, p.hidden, 'tile', t.entity)}><span ${ctx.at('label', 'hc-eye', t.entity)}>${ctx.text('label', label, t.entity)}</span><span ${ctx.at('numeral', 'hc-num', t.entity)}>${esc(t.text)}${t.unit ? `<span class="hc-unit">${esc(t.unit)}</span>` : ''}</span></div>`
      : '';
  return `<div class="hc-line1">${header(ctx, cfg, m, p)}<div class="hc-stats">${mini}${stat(steps, 'Steps')}${stat(hr, 'Heart')}</div></div>`;
}

function body(ctx: CardContext, cfg: Cfg, m: HealthModel, p: PersonView): string {
  if (p.empty) return emptyHtml(ctx, p.empty.title, p.empty.lines, p.id);
  switch (m.variant) {
    case 'rings': {
      if (p.rings.length) return ringsHtml(ctx, cfg, p);
      const tiles = tilesHtml(ctx, cfg, p, 'summary');
      return (
        emptyHtml(
          ctx,
          `No activity rings for ${p.name}.`,
          [
            'Steps, energy or exercise sensors were not found: choose them under Sensors in this card.',
          ],
          `${p.id}|rings`,
        ) + tiles
      );
    }
    case 'summary': {
      const t = tilesHtml(ctx, cfg, p, 'summary');
      return (
        t ||
        emptyHtml(
          ctx,
          `None of the chosen metrics were found for ${p.name}.`,
          ['Pick other metrics, or choose the sensors under Sensors in this card.'],
          `${p.id}|tiles`,
        )
      );
    }
    case 'sleep': {
      const s = sleepHtml(ctx, p, m.trends[`${p.id}|sleep`], m.sleepGoal[p.id]);
      return (
        s ||
        emptyHtml(
          ctx,
          `No sleep data for ${p.name} yet.`,
          [
            'Sleep appears once a night is recorded and the sleep sensors are turned on in the Companion app (Apple Health Sensors).',
          ],
          `${p.id}|sleep`,
        )
      );
    }
    case 'trend': {
      if (p.hidden) return tilesHtml(ctx, cfg, p, 'trend');
      const t = trendsHtml(ctx, cfg, p, m.trends, m.history);
      return (
        t ||
        emptyHtml(
          ctx,
          `Nothing to plot for ${p.name} yet.`,
          ['Steps or heart rate sensors were not found: choose them under Sensors in this card.'],
          `${p.id}|trend`,
        )
      );
    }
    default:
      return '';
  }
}

export function healthHtml(ctx: CardContext, cfg: Cfg, m: HealthModel): string {
  if (!m.people.length) return '<div class="dc-empty">Choose a person to show their health.</div>';
  const many = m.people.length > 1;
  // style rules read states: a rule that turns a number red would show which side of a limit it is on, so a hidden person is drawn without the card's rules
  const plain = new CardContext({ ...ctx.cfg, rules: [] }, ctx.states, ctx.spec, ctx.env);
  const sections = m.people.map((p) => {
    const c = p.hidden ? plain : ctx;
    const inner =
      m.variant === 'compact' && !p.empty
        ? compact(c, cfg, m, p)
        : header(c, cfg, m, p) + body(c, cfg, m, p);
    return `<section class="${cx('hc-person', p.hidden && 'hc-hidden')}" data-key="${esc(p.id)}">${inner}</section>`;
  });
  const foot =
    on(cfg, 'show_footer') && ctx.visible('footer')
      ? `<p ${ctx.at('footer', 'hc-foot')}>${ctx.text('footer', HEALTH_FOOTNOTE)}</p>`
      : '';
  return `<div class="${cx('hc', m.variant, m.layout, many && 'many')}"><div class="hc-people">${sections.join('')}</div>${foot}</div>`;
}
