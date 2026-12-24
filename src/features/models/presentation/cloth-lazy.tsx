// The cloth driver of model curtains loads the first time a placed curtain made from a model is drawn, so a plan without one never downloads the solver.
import dynamic from 'next/dynamic';

export const ClothDriver = dynamic(() => import('./cloth-driver'), { ssr: false });
