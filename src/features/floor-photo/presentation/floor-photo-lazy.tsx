// The floor photo dialog (the pixel pipeline, the camera and file pickers) other features open: it loads the first time it is rendered, so the editors that never start the flow do not download it.
import dynamic from 'next/dynamic';

export const FloorPhotoMaker = dynamic(() => import('./floor-photo-maker'), { loading: () => null });
