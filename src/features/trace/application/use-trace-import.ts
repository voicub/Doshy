import { useEffect, useRef, useState, type DragEvent, type RefObject } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/trace/domain/trace.module';
import type { ITraceImportService } from '@/features/trace/domain/trace-import.service.interface';
import { TRACE_TYPES } from '@/features/trace/domain/trace.types';
import { putTrace } from './trace-edit.service';
import { traceView, useTraceUi } from './trace-ui.store';

export type Importer = {
  busy: boolean;
  message: string | null;
  /** Opens the file dialog. */
  browse: () => void;
  /** The hidden file input's ref and its change handler: render one input with them. */
  inputRef: RefObject<HTMLInputElement | null>;
  choose: (file: File | undefined) => void;
  /** Drag and drop onto whatever these spread on. */
  drop: {
    onDragOver: (e: DragEvent) => void;
    onDragLeave: () => void;
    onDrop: (e: DragEvent) => void;
  };
  over: boolean;
};

/** Choosing a picture, by the file dialog (a phone offers its camera too) or by dropping a file: decode, store, and set it as the plan's image in one undo step. */
export function useTraceImport(): Importer {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const working = useRef(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const run = async (f: File | undefined) => {
    if (!f || working.current) return;
    working.current = true;
    setBusy(true);
    setMessage(null);
    const got = await getInjection<ITraceImportService>(TRACE_TYPES.ImportService).importFile(
      f,
      traceView.rect,
    );
    working.current = false;
    if (!alive.current) return; // the panel was closed meanwhile: the picture stays stored, the plan stays as it was
    setBusy(false);
    if (!got.ok) return setMessage(got.message);
    const ui = useTraceUi.getState();
    ui.clearSuggestions();
    ui.stopCalib();
    putTrace(got.trace);
  };
  const choose = (f: File | undefined) => void run(f);
  const drop = {
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault(); // allows the drop
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setOver(false);
      choose(e.dataTransfer.files[0]);
    },
  };
  return { busy, message, browse: () => inputRef.current?.click(), inputRef, choose, drop, over };
}
