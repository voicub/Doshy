'use client';
import type { Mood } from '@/features/mobile/domain/mobile-view.utils';
import './mobile-weather.css';

/**
 * The sky behind the weather card, drawn with CSS only: gradients, drifting clouds, rain streaks, snow, stars, a sun glow and a lightning flash. Decorative
 * (aria-hidden). Without motion (Eco, Light, prefers-reduced-motion) the same layers stand still.
 */
export default function WeatherBackdrop({ mood }: { mood: Mood }) {
  const clouds =
    mood === 'cloud' ||
    mood === 'rain' ||
    mood === 'storm' ||
    mood === 'snow' ||
    mood === 'wind' ||
    mood === 'fog';
  return (
    <div className="mvw-sky" data-mood={mood} aria-hidden>
      {mood === 'clear' && <i className="mvw-sun" />}
      {mood === 'night' && <i className="mvw-stars" />}
      {clouds && (
        <>
          <i className="mvw-cloud c1" />
          <i className="mvw-cloud c2" />
          <i className="mvw-cloud c3" />
        </>
      )}
      {(mood === 'rain' || mood === 'storm') && <i className="mvw-rain" />}
      {mood === 'snow' && <i className="mvw-snow" />}
      {mood === 'storm' && <i className="mvw-flash" />}
      {mood === 'fog' && <i className="mvw-fog" />}
      {mood === 'wind' && <i className="mvw-wind" />}
    </div>
  );
}
