'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { placeTip } from '@/core/utils/tip-placement.utils';

type Shown = { text: string; rect: DOMRect };
const TOUCH_SHOW_MS = 900;

const tipOf = (t: EventTarget | null) =>
  t instanceof Element ? t.closest<HTMLElement>('[data-tip]') : null;

/**
 * The hover label of every control that has `data-tip` (the mode bar, the statistics refresh button), drawn in one layer above the whole HUD (`--z-tooltip`, src/app/layers.css).
 * A label drawn inside its button (the old `::after`) was ranked with that button's panel and ended up under the media player and every card that sat above the mode bar.
 * Scene hover tips (SceneHtml `tip`) are attached to this same layer. Shown on mouse hover and keyboard focus; on a touch screen for a moment after the press.
 */
export default function TipLayer() {
  const [shown, setShown] = useState<Shown | null>(null);
  const pop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let touchTimer = 0;
    const show = (el: HTMLElement) =>
      setShown({ text: el.dataset.tip ?? '', rect: el.getBoundingClientRect() });
    const hide = () => setShown(null);
    const over = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const el = tipOf(e.target);
      if (el) show(el);
      else hide(); // the label's button may be gone (a view switch re-renders the mode bar): no pointerout came for it
    };
    const out = (e: PointerEvent) => {
      const el = tipOf(e.target);
      if (el && tipOf(e.relatedTarget) !== el) hide();
    };
    const down = (e: PointerEvent) => {
      const el = e.pointerType === 'touch' ? tipOf(e.target) : null;
      if (!el) return;
      show(el);
      clearTimeout(touchTimer);
      touchTimer = window.setTimeout(hide, TOUCH_SHOW_MS);
    };
    const focusIn = (e: FocusEvent) => {
      const el = tipOf(e.target);
      if (el?.matches(':focus-visible')) show(el);
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    document.addEventListener('pointerover', over);
    document.addEventListener('pointerout', out);
    document.addEventListener('pointerdown', down);
    document.addEventListener('focusin', focusIn);
    document.addEventListener('focusout', hide);
    document.addEventListener('keydown', key);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('blur', hide);
    return () => {
      clearTimeout(touchTimer);
      document.removeEventListener('pointerover', over);
      document.removeEventListener('pointerout', out);
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('focusin', focusIn);
      document.removeEventListener('focusout', hide);
      document.removeEventListener('keydown', key);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('blur', hide);
    };
  }, []);

  // measured after the text is in, before the first paint
  useLayoutEffect(() => {
    const el = pop.current;
    if (!el || !shown) return;
    const { left, top } = placeTip(
      shown.rect,
      { width: el.offsetWidth, height: el.offsetHeight },
      { width: innerWidth, height: innerHeight },
    );
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }, [shown]);

  return (
    <div className="tip-layer" aria-hidden="true">
      {shown && (
        <div ref={pop} className="tip-pop">
          {shown.text}
        </div>
      )}
    </div>
  );
}
