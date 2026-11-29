// The Poly Haven panels other features open (the catalog drawer, the paint panel, the material look, the HDRI picker). Each loads the first time it is rendered, so
// the kiosk and the editors that never open them do not download the browsers.
import dynamic from 'next/dynamic';

export const PolyHavenModelPick = dynamic(() => import('./poly-haven-model-pick'));
export const PolyHavenBrowser = dynamic(() => import('./poly-haven-browser'));
export const MaterialBrowse = dynamic(() => import('./material-browse'));
