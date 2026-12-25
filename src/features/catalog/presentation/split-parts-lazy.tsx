// The Split parts dialog loads the first time it is opened (it brings the 3D preview and, once a model is opened, the part finder and exporter), so the catalog,
// the inspector and the import form stay as small as before.
import dynamic from 'next/dynamic';

export const SplitPartsDialog = dynamic(() => import('./split-parts-dialog'));
