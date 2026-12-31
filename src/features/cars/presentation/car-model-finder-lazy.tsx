// The real model finder of a car: it loads the first time the dialog is opened (it pulls the finder hook, the template fitting and three helpers).
import dynamic from 'next/dynamic';

export const CarModelFinder = dynamic(() => import('./car-model-finder'), { loading: () => null });
