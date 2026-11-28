'use client';
import { useStore } from '@/features/plans/application/plans.store';
import {
  greeting,
  initials,
  isHome,
  nameOf,
  shortNumber,
  weatherWords,
} from '@/features/mobile/domain/mobile-view.utils';
import { useNowTick } from '@/features/mobile/application/use-now-tick';
import { weatherIcon } from '@/features/mobile/domain/weather-icons.utils';

const MAX_FACES = 4;

/** The top of the page: a greeting for the time of day, who is home, and the weather now. Nothing here is a control. Left out when the home has neither people nor weather. */
export default function MobileHero() {
  const now = useNowTick();
  const states = useStore((s) => s.states);
  const people = Object.values(states).filter((s) => s.entity_id.startsWith('person.'));
  const home = people.filter(isHome);
  const wx = Object.values(states).find((s) => s.entity_id.startsWith('weather.'));
  if (!people.length && !wx) return null;
  const night = states['sun.sun']?.state === 'below_horizon';
  const Glyph = weatherIcon(night && wx?.state === 'sunny' ? 'clear-night' : wx?.state);
  const temp = wx?.attributes.temperature;
  return (
    <section className="mv-hero" aria-label="Summary">
      <div className="mv-hero-l">
        <p className="mv-hello">{greeting(new Date(now).getHours())}</p>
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
