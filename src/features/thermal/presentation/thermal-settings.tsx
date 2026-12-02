'use client';
import NumField from '@/core/components/ui/num-field';
import { useStore } from '@/features/plans/application/plans.store';
import {
  MASS_J_PER_M2K,
  resolveThermal,
  withThermalPatch,
  type ThermalMass,
  type ThermalSettings,
} from '@/features/thermal/domain/thermal.model';
import './climate.css';

/** Every edit is one undo step in the plan. */
const edit = (patch: ThermalSettings) =>
  useStore.getState().editPlan((p) => withThermalPatch(p, patch));

const MASS_LABEL: Record<ThermalMass, string> = {
  light: 'Light (timber frame)',
  medium: 'Medium (brick and plaster)',
  heavy: 'Heavy (concrete, stone)',
};

/** The band a room counts as comfortable in: used by "time above / below comfort" and the grey of the hour chart. */
export function ComfortSettingsFields() {
  const { comfort } = resolveThermal(useStore((s) => s.plan));
  return (
    <div className="cl-controls">
      <NumField
        label="Coldest comfortable"
        unit="°C"
        value={comfort.tempMin}
        min={5}
        max={30}
        step={0.5}
        live={false}
        onChange={(tempMin) => edit({ comfort: { tempMin } })}
      />
      <NumField
        label="Warmest comfortable"
        unit="°C"
        value={comfort.tempMax}
        min={10}
        max={40}
        step={0.5}
        live={false}
        onChange={(tempMax) => edit({ comfort: { tempMax } })}
      />
      <NumField
        label="Driest comfortable"
        unit="%"
        value={comfort.humMin}
        min={0}
        max={90}
        step={5}
        live={false}
        onChange={(humMin) => edit({ comfort: { humMin } })}
      />
      <NumField
        label="Dampest comfortable"
        unit="%"
        value={comfort.humMax}
        min={10}
        max={100}
        step={5}
        live={false}
        onChange={(humMax) => edit({ comfort: { humMax } })}
      />
      <NumField
        label="Stuffy above"
        unit="ppm"
        value={comfort.co2Max}
        min={400}
        max={5000}
        step={100}
        live={false}
        onChange={(co2Max) => edit({ comfort: { co2Max } })}
      />
    </div>
  );
}

/** The knobs of the open-window heat loss estimate. */
export function LeakSettingsFields() {
  const { leak } = resolveThermal(useStore((s) => s.plan));
  return (
    <div className="cl-controls">
      <NumField
        label="How far windows open"
        unit="x"
        value={leak.openFraction}
        min={0.1}
        max={1}
        step={0.1}
        live={false}
        onChange={(openFraction) => edit({ leak: { openFraction } })}
      />
      <NumField
        label="Loss correction"
        unit="x"
        value={leak.ventScale}
        min={0.2}
        max={3}
        step={0.1}
        live={false}
        onChange={(ventScale) => edit({ leak: { ventScale } })}
      />
      <NumField
        label="Wind at the house"
        unit="m/s"
        value={leak.windMs}
        min={0}
        max={15}
        step={0.5}
        live={false}
        onChange={(windMs) => edit({ leak: { windMs } })}
      />
      <NumField
        label="Price of heat"
        unit="per kWh"
        value={leak.pricePerKwh ?? 0}
        min={0}
        max={10}
        step={0.01}
        live={false}
        onChange={(v) => edit({ leak: { pricePerKwh: v > 0 ? v : undefined } })}
      />
    </div>
  );
}

/** The assumptions of the overheating study: change them to match the house. */
export function OverheatSettingsFields() {
  const { overheat } = resolveThermal(useStore((s) => s.plan));
  return (
    <div className="cl-controls">
      <NumField
        label="Too warm above"
        unit="°C"
        value={overheat.limit}
        min={18}
        max={40}
        step={0.5}
        live={false}
        onChange={(limit) => edit({ overheat: { limit } })}
      />
      <label className="cl-field">
        <span>Walls and floors</span>
        <select
          value={overheat.mass}
          onChange={(e) => {
            const mass = (['light', 'medium', 'heavy'] as const).find((m) => m === e.target.value);
            if (mass) edit({ overheat: { mass } });
          }}
        >
          {(Object.keys(MASS_J_PER_M2K) as ThermalMass[]).map((m) => (
            <option key={m} value={m}>
              {MASS_LABEL[m]}
            </option>
          ))}
        </select>
      </label>
      <NumField
        label="People and appliances"
        unit="W/m²"
        value={overheat.internalGain}
        min={0}
        max={30}
        step={0.5}
        live={false}
        onChange={(internalGain) => edit({ overheat: { internalGain } })}
      />
      <NumField
        label="Heat leaving by itself"
        unit="W/K per m²"
        value={overheat.lossPerM2}
        min={0.2}
        max={6}
        step={0.1}
        live={false}
        onChange={(lossPerM2) => edit({ overheat: { lossPerM2 } })}
      />
      <NumField
        label="Glass lets in"
        unit="share of sun"
        value={overheat.glassG}
        min={0.1}
        max={0.9}
        step={0.05}
        live={false}
        onChange={(glassG) => edit({ overheat: { glassG } })}
      />
      <NumField
        label="Design day high"
        unit="°C"
        value={overheat.presetHigh}
        min={10}
        max={50}
        step={1}
        live={false}
        onChange={(presetHigh) => edit({ overheat: { presetHigh } })}
      />
      <NumField
        label="Design day low"
        unit="°C"
        value={overheat.presetLow}
        min={-10}
        max={35}
        step={1}
        live={false}
        onChange={(presetLow) => edit({ overheat: { presetLow } })}
      />
    </div>
  );
}
