'use client';
import type { PhItem } from '@/features/polyhaven/domain/polyhaven.utils';
import { getInjection } from '@/core/di/container';
import '@/features/polyhaven/domain/polyhaven.module';
import { modelDetail } from '@/features/polyhaven/domain/polyhaven-piece.utils';
import { POLYHAVEN_TYPES } from '@/features/polyhaven/domain/polyhaven.types';
import type { IPolyHavenClient } from '@/features/polyhaven/domain/polyhaven.repository.interface';
import PolyHavenBrowser from './poly-haven-browser';

const client = getInjection<IPolyHavenClient>(POLYHAVEN_TYPES.Client);

/** "Import from Poly Haven": pick a model; its file (one .glb, textures inside) then goes through the same import form as a file from this computer. */
export default function PolyHavenModelPick({
  onPicked,
  onClose,
}: {
  onPicked: (item: PhItem, file: File) => void;
  onClose: () => void;
}) {
  return (
    <PolyHavenBrowser
      type="models"
      title="Poly Haven models"
      pickLabel="Import this model"
      detail={modelDetail}
      onClose={onClose}
      onPick={async (item) => {
        const bytes = await client.download('model', item.id);
        onPicked(item, new File([bytes], `${item.id}.glb`, { type: 'model/gltf-binary' }));
      }}
    />
  );
}
