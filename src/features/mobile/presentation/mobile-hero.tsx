'use client';
import { useEffect, useRef } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import {
  greeting,
  initials,
  isHome,
  nameOf,
  shortNumber,
  weatherWords,
} from '@/features/mobile/domain/mobile-view.utils';
import type { ResolvedLook } from '@/features/mobile/domain/mobile-look-resolve.utils';
import { useNowTick } from '@/features/mobile/application/use-now-tick';
import { weatherIcon } from '@/features/mobile/domain/weather-icons.utils';
import { useMotionLevel } from './motion.context';
import './mobile-hero.css';

const MAX_FACES = 4;
/** The hero has faded out after the page has scrolled this far (px). */
const FADE_PX = 240;

/**
 * The top of the page: a greeting for the time of day, the date, who is home (a stack of faces) and the weather now. Nothing here is a control. The look decides its style
 * (`big`, `compact`, `glass`, or `none` = not drawn) and whether it greets at all; with the look's parallax on, it drifts and fades slowly as the page scrolls (one custom
 * property on this element per frame, transform and opacity only). Left out when the home has neither people nor weather.
 */
export default function MobileHero({ look }: { look: ResolvedLook }) {
  const now = useNowTick();
  const level = useMotionLevel();
  const states = useStore((s) => s.states);
  const root = useRef<HTMLElement>(null);
  const drift = look.fx.parallax && level !== 'off';
  const people = Object.values(states).filter((s) => s.entity_id.startsWith('person.'));
  const home = people.filter(isHome);
  const wx = Object.values(states).find((s) => s.entity_id.startsWith('weather.'));
  const shown = look.hero.style !== 'none' && (people.length > 0 || Boolean(wx));

  useEffect(() => {
    const el = root.current;
    const scroller = el?.closest<HTMLElement>('.mv-scroll');
    if (!el || !scroller || !drift) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      el.style.setProperty('--sp', String(Math.min(1, scroller.scrollTop / FADE_PX)));
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(read);
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
      el.style.removeProperty('--sp');
    };
  }, [drift, shown]);

  if (!shown) return null;
  const date = new Date(now);
  const night = states['sun.sun']?.state === 'below_horizon';
  const Glyph = weatherIcon(night && wx?.state === 'sunny' ? 'clear-night' : wx?.state);
  const temp = wx?.attributes.temperature;
  const today = date.toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return (
    <section
      className="mv-hero"
      ref={root}
      data-style={look.hero.style}
      data-drift={drift ? '1' : undefined}
      aria-label="Summary"
    >
      <div className="mv-hero-l">
        <p className="mv-date">{today}</p>
        {look.hero.greeting && <p className="mv-hello">{greeting(date.getHours())}</p>}
        {people.length > 0 && (
          <div
            className="mv-faces"
            role="group"
            aria-label={
              home.length ? `${home.length} of ${people.length} at home` : 'Nobody at home'
            }
          >
            {home.slice(0, MAX_FACES).map((p) => (
              <span key={p.entity_id} className="mv-face" title={nameOf(p.entity_id, states)}>
                {initials(nameOf(p.entity_id, states))}
              </span>
            ))}
            <span className="mv-faces-t">
              {home.length ? `${home.length} of ${people.length} home` : 'Nobody home'}
            </span>
          </div>
        )}
      </div>
      {wx && temp !== undefined && (
        <div
          className="mv-hero-r"
          role="group"
          aria-label={`Weather: ${shortNumber(temp)} degrees, ${weatherWords(wx.state)}`}
        >
          <Glyph size={34} weight="duotone" aria-hidden />
          <div>
            <b>{shortNumber(temp)}°</b>
            <small>{weatherWords(wx.state)}</small>
          </div>
        </div>
      )}
    </section>
  );
}
