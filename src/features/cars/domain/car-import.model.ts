import type { ImportReport, ModelAttribution } from '@/features/models/domain/model-library.model';

/** Progress of preparing a model: a fraction 0..1 and what is happening in plain words. */
export type ImportStep = (fraction: number, label: string) => void;

/** One alternative the server ranked below its pick (shown to the user, who can ask for the next one). */
export type AutoAlt = {
  uid: string;
  name: string;
  author: string;
  license: { slug: string; label: string };
  faces: number;
  thumb?: string;
  url: string;
  score: number;
};

/** A clean .glb from the server with its credits. */
export type ModelDownload = {
  buf: ArrayBuffer;
  attribution: ModelAttribution;
  report: ImportReport;
};

/** The server's own pick for a catalogue car: the model, its credits, how it scored and what came next. */
export type AutoDownload = ModelDownload & {
  pick: { uid: string; score: number; heavy: boolean };
  alternatives: AutoAlt[];
};
