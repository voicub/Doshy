import { useRef, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/floor-import/domain/floor-import.module';
import type { IFloorImportService } from '@/features/floor-import/domain/floor-import.service.interface';
import { FLOOR_IMPORT_TYPES } from '@/features/floor-import/domain/floor-import.types';
import { activeLevelId, onLevel } from '@/features/plans/domain/levels.utils';
import { planBounds } from '@/features/plans/domain/geometry.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { importPicture } from './import-picture.service';
import { useFloorImport } from './floor-import.store';

/** Choosing a drawing or scan: read it, then either preview it (a drawing) or set it as the plan's picture. Busy and plain-word message for the panel. */
export function useFloorImportFile() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const working = useRef(false);
  const choose = async (file: File | undefined) => {
    if (!file || working.current) return;
    working.current = true;
    setBusy(true);
    setMessage(null);
    const got = await getInjection<IFloorImportService>(FLOOR_IMPORT_TYPES.Service).read(file);
    if (got.kind === 'failed') setMessage(got.message);
    else if (got.kind === 'picture') setMessage(await importPicture(file));
    else {
      const s = useStore.getState();
      const level = activeLevelId(s);
      const b = planBounds({ ...s.plan, ...onLevel(s.plan, level) });
      const centre = b ? { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 } : { x: 0, y: 0 };
      s.setTool('select');
      useFloorImport
        .getState()
        .start(got.parsed, got.name, centre, level, onLevel(s.plan, level).walls.length > 0);
    }
    working.current = false;
    setBusy(false);
  };
  return { busy, message, choose };
}
