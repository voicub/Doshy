'use client';
import { useStore } from '@/features/plans/application/plans.store';
import { activeLevelId } from '@/features/plans/domain/levels.utils';
import { useInfraUi } from '@/features/utilities-layers/application/infra-ui.store';
import { DBM_RANGE } from '@/features/utilities-layers/domain/infra.model';
import {
  addSample,
  clearSurvey,
  newSampleId,
  removeSample,
  surveyOf,
} from '@/features/utilities-layers/domain/network.utils';
import { BANDS, BAND_LABEL } from '@/features/utilities-layers/domain/wifi-model.utils';
import { MIN_SAMPLES } from '@/features/utilities-layers/domain/wifi-survey.utils';
import '@/features/measure/presentation/measure.css';
import './infra-layers.css';

const clampDbm = (n: number) => Math.min(DBM_RANGE.max, Math.max(DBM_RANGE.min, Math.round(n)));

/** The bar of the Wi-Fi survey tool: stand somewhere, tap the plan where you are, type what your phone says and add the reading. */
export default function WifiSurveyBar() {
  const plan = useStore((s) => s.plan);
  const { band, at, dbm, sample } = useInfraUi();
  const set = useInfraUi.getState().set;
  const mine = surveyOf(plan).filter((s) => s.band === band);
  const add = () => {
    if (!at) return;
    const s = useStore.getState();
    const id = newSampleId(s.plan);
    s.editPlan((p) => addSample(p, { id, x: at.x, y: at.y, level: activeLevelId(s), band, dbm }));
    set({ at: null });
  };
  return (
    <aside className="mz-bar hud brackets" aria-label="Wi-Fi survey tool">
      <div className="plan-bar-row mz-row">
        <b>Wi-Fi survey</b>
        <div className="ul-seg" role="group" aria-label="Band">
          {BANDS.map((b) => (
            <button
              key={b}
              className="ul-btn"
              aria-pressed={band === b}
              onClick={() => set({ band: b, sample: null })}
            >
              {BAND_LABEL[b]}
            </button>
          ))}
        </div>
        <label className="mz-field">
          <span>Signal now: {dbm} dBm (type it without the minus)</span>
          <span className="ul-seg">
            <button
              className="ul-btn"
              aria-label="Weaker by 1"
              onClick={() => set({ dbm: clampDbm(dbm - 1) })}
            >
              -
            </button>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={-DBM_RANGE.min}
              aria-label="Signal strength in dBm, without the minus sign"
              value={Math.abs(dbm)}
              onChange={(e) => set({ dbm: clampDbm(-Math.abs(Number(e.target.value) || 0)) })}
            />
            <button
              className="ul-btn"
              aria-label="Stronger by 1"
              onClick={() => set({ dbm: clampDbm(dbm + 1) })}
            >
              +
            </button>
          </span>
        </label>
        <button className="mz-chip" disabled={!at} onClick={add}>
          Add reading here
        </button>
        {sample && (
          <button
            className="mz-chip"
            onClick={() => {
              useStore.getState().editPlan((p) => removeSample(p, sample));
              set({ sample: null });
            }}
          >
            Remove the picked reading
          </button>
        )}
        <button
          className="mz-chip"
          disabled={!mine.length}
          onClick={() => useStore.getState().editPlan((p) => clearSurvey(p, band))}
        >
          Clear {BAND_LABEL[band]} readings
        </button>
        <span className="field-note mz-note">
          Stand where you want to measure, tap that spot on the plan, read the signal from your
          phone's Wi-Fi details (a negative number such as -62), then add it.
          {` ${mine.length} reading${mine.length === 1 ? '' : 's'} on ${BAND_LABEL[band]}${mine.length < MIN_SAMPLES ? `; at least ${MIN_SAMPLES} calibrate the estimate.` : '.'}`}
        </span>
      </div>
    </aside>
  );
}
