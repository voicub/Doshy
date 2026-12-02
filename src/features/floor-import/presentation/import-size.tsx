'use client';
import { ArrowArcLeftIcon, ArrowArcRightIcon, CrosshairIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import MonoLabel from '@/core/components/ui/mono-label';
import { Block, Switch } from '@/features/site/presentation/site-bits';
import {
  useFloorImport,
  MATCH_STEPS,
} from '@/features/floor-import/application/floor-import.store';
import {
  UNIT_CHOICES,
  UNIT_LABEL,
  UNIT_M,
  longestSide,
} from '@/features/floor-import/domain/import-units.utils';
import { parseDistance, lenText } from '@/features/trace/domain/trace-distance.utils';
import type { LengthUnit } from '@/features/floor-import/domain/floor-import.model';

/** The longest side as read from the file in the chosen unit, so the person can compare it with what they know. */
function RealLength({ unit, shown }: { unit: LengthUnit; shown: number }) {
  const real = useFloorImport((s) => s.tidy?.realLongest ?? null);
  const [text, setText] = useState(real ? String(real) : '');
  useEffect(() => setText(real ? String(Number(real.toFixed(3))) : ''), [real]);
  const metres = parseDistance(text);
  const bad = text.trim() !== '' && metres === null;
  const commit = () => useFloorImport.getState().setTidy({ realLongest: metres });
  return (
    <label className="field">
      <MonoLabel>Its longest side really is</MonoLabel>
      <input
        inputMode="decimal"
        enterKeyHint="done"
        placeholder={`${lenText(shown)} (from the ${unit})`}
        value={text}
        aria-invalid={bad}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => !bad && commit()}
        onKeyDown={(e) => e.key === 'Enter' && !bad && commit()}
      />
      <span className="field-note">
        Leave empty to trust the unit. Type 12.4 or 1240 cm to fix the size from one length you
        know.
      </span>
    </label>
  );
}

/** Where it sits: unit, real size, layers, double lines, squaring, turning and lining up on the walls already there. */
export default function ImportSize({ walls }: { walls: number }) {
  const { parsed, tidy, place, matchPts, match } = useFloorImport();
  if (!parsed || !tidy) return null;
  const s = useFloorImport.getState();
  const inUnit = longestSide(parsed.measured);
  const turnBy = (d: number) => s.setPlace({ turn: Math.round((place.turn + d) * 10) / 10 });
  return (
    <Block title="Size and position" name="size">
      <label className="field">
        <MonoLabel>The file is measured in</MonoLabel>
        <select
          value={tidy.unit}
          onChange={(e) => s.setTidy({ unit: e.target.value as LengthUnit })}
        >
          {UNIT_CHOICES.map((u) => (
            <option key={u} value={u}>
              {UNIT_LABEL[u]}
            </option>
          ))}
        </select>
      </label>
      {parsed.unit === null && (
        <p className="field-note">
          This file does not say its unit. Pick the one that gives the size you expect:{' '}
          {lenText(inUnit * UNIT_M[tidy.unit])} here.
        </p>
      )}
      <RealLength unit={tidy.unit} shown={inUnit * UNIT_M[tidy.unit]} />
      {parsed.layers.length > 1 && (
        <fieldset className="fi-layers">
          <legend>
            <MonoLabel>Layers to use</MonoLabel>
          </legend>
          {parsed.layers.map((l) => (
            <label key={l.name} className="fi-check">
              <input
                type="checkbox"
                checked={!tidy.layersOff.includes(l.name)}
                onChange={(e) =>
                  s.setTidy({
                    layersOff: e.target.checked
                      ? tidy.layersOff.filter((n) => n !== l.name)
                      : [...tidy.layersOff, l.name],
                  })
                }
              />
              <span>{l.name}</span>
              <small>{l.walls} lines</small>
            </label>
          ))}
        </fieldset>
      )}
      <Switch
        on={tidy.doubleLines}
        label="Walls are drawn as two lines"
        onChange={(doubleLines) => s.setTidy({ doubleLines })}
      />
      <Switch
        on={place.squareUp}
        label="Straighten it square to the plan"
        onChange={(squareUp) => s.setPlace({ squareUp })}
      />
      <div className="tr-two" role="group" aria-label="Turn the drawing">
        <button type="button" className="btn" onClick={() => turnBy(-90)}>
          <ArrowArcLeftIcon size={16} aria-hidden /> 90
        </button>
        <button type="button" className="btn" onClick={() => turnBy(90)}>
          <ArrowArcRightIcon size={16} aria-hidden /> 90
        </button>
        <button type="button" className="btn" onClick={() => turnBy(-1)}>
          <ArrowArcLeftIcon size={16} aria-hidden /> 1
        </button>
        <button type="button" className="btn" onClick={() => turnBy(1)}>
          <ArrowArcRightIcon size={16} aria-hidden /> 1
        </button>
      </div>
      {walls > 0 && (
        <>
          {matchPts ? (
            <p className="sp-status" role="status">
              Line it up: click {MATCH_STEPS[matchPts.length]} ({matchPts.length + 1} of 4)
            </p>
          ) : (
            <button type="button" className="btn sp-wide" onClick={() => s.matchStart()}>
              <CrosshairIcon size={16} aria-hidden />{' '}
              {match ? 'Line it up again' : 'Line it up on my walls'}
            </button>
          )}
          {matchPts && (
            <button type="button" className="btn sp-wide" onClick={() => s.matchStop()}>
              Cancel (Esc)
            </button>
          )}
          <p className="field-note">
            Click a corner of the drawing, then the same corner on your plan, then a second pair.
            The drawing is moved and turned to fit. Its size is not changed.
          </p>
        </>
      )}
    </Block>
  );
}
