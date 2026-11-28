'use client';
import { TAB_ICONS, tabIcon } from '@/features/mobile/domain/mobile-tab-icons.utils';

/** The icons a tab can have, as a grid of toggle buttons (one choice). */
export default function MobileIconPicker({
  value,
  label,
  onPick,
}: {
  value: string;
  label: string;
  onPick: (icon: string) => void;
}) {
  return (
    <div className="mc-icons" role="radiogroup" aria-label={label}>
      {TAB_ICONS.map(({ key, label: name }) => {
        const Glyph = tabIcon(key);
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={value === key}
            aria-label={name}
            title={name}
            className="pl-icon"
            onClick={() => onPick(key)}
          >
            <Glyph size={20} aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
