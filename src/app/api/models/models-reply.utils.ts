import type { Failure, ImportOk } from '@/features/models/domain/model-library.model';
import { bytesResponse } from '@/core/services/http/bytes-response.utils';

/** A refusal as a route's JSON reply (every /api/models route answers its failures this way). */
export const failureResponse = (f: Failure): Response =>
  Response.json({ error: f.error }, { status: f.status });

/** A cleaned model file with its attribution (and import report) in the `x-housey-model` header. */
export const modelResponse = (r: Pick<ImportOk, 'glb' | 'header'>): Response =>
  bytesResponse(r.glb, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(r.glb.byteLength),
      'x-housey-model': r.header,
      'Cache-Control': 'no-store',
    },
  });
