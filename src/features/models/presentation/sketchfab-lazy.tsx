// The model finder (Sketchfab, Poly Haven and the other libraries) and the plan's model budget meter that other features open (the catalog drawer, the inspector, the plan's settings). Each loads the first time it
// is rendered, so the kiosk and the editors that never open them do not download the finder or the optimiser.
import dynamic from 'next/dynamic';

export const SketchfabModelPick = dynamic(() => import('./model-finder'));
export const ModelBudgetMeter = dynamic(() => import('./model-budget-meter'));
