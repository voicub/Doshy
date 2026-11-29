'use client';
import type { HeroStyle, NavKind, NavPosition } from '@/features/mobile/domain/mobile-look.model';
import type { LookCtl } from '@/features/mobile/application/use-look-ctl';
import MobileChoice, { type Choice } from './mobile-choice';

const NAV_CHOICES: readonly Choice<NavKind>[] = [
  {
    value: 'dock',
    label: 'Dock',
    hint: 'A floating bar with a sliding highlight, like a phone dock.',
  },
  { value: 'pill', label: 'Pill', hint: 'A small floating capsule.' },
  { value: 'bar', label: 'Bar', hint: 'A full-width bar at the edge of the screen.' },
  {
    value: 'rail',
    label: 'Side rail',
    hint: 'A column of icons on the left (best on wide screens).',
  },
  { value: 'top', label: 'Top tabs', hint: 'Tabs under the header.' },
];
const POSITION_CHOICES: readonly Choice<NavPosition>[] = [
  { value: 'bottom', label: 'Bottom', hint: 'Within thumb reach.' },
  { value: 'top', label: 'Top', hint: 'Under the header.' },
];
const HERO_CHOICES: readonly Choice<HeroStyle>[] = [
  { value: 'big', label: 'Big', hint: 'A large greeting, the date, who is home and the weather.' },
  { value: 'glass', label: 'Glass', hint: 'The same on a frosted glass panel.' },
  { value: 'compact', label: 'Small', hint: 'One slim line.' },
  { value: 'none', label: 'None', hint: 'Straight to the cards.' },
];

/** How you move between tabs: the kind of navigation, where it sits, whether it shows words. */
export function MobileLookNav({ ctl }: { ctl: LookCtl }) {
  const n = ctl.spec.nav;
  return (
    <div className="mc-settings">
      <MobileChoice
        label="Tabs look like"
        value={n.kind}
        choices={NAV_CHOICES}
        onChange={(kind) => ctl.part('nav', { kind })}
      />
      <MobileChoice
        label="Tabs sit at the"
        value={n.position}
        choices={POSITION_CHOICES}
        onChange={(position) => ctl.part('nav', { position })}
      />
      <label className="mc-check">
        <input
          type="checkbox"
          checked={n.labels}
          onChange={(e) => ctl.part('nav', { labels: e.target.checked })}
        />
        <span>Show the tab names under the icons</span>
      </label>
    </div>
  );
}

/** The header at the top of the page. */
export function MobileLookHero({ ctl }: { ctl: LookCtl }) {
  const h = ctl.spec.hero;
  return (
    <div className="mc-settings">
      <MobileChoice
        label="Header"
        value={h.style}
        choices={HERO_CHOICES}
        onChange={(style) => ctl.part('hero', { style })}
      />
      <label className="mc-check">
        <input
          type="checkbox"
          checked={h.greeting}
          onChange={(e) => ctl.part('hero', { greeting: e.target.checked })}
        />
        <span>Say good morning, afternoon or evening</span>
      </label>
    </div>
  );
}
