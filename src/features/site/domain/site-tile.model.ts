/** What the tile use case hands its route: the picture and its headers' values, or the status and sentence of the refusal (plus headers the refusal carries). */
export type SiteTileAnswer =
  | { ok: true; bytes: Uint8Array; type: string; credit: string; maxZoom: number }
  | { ok: false; status: number; error: string; headers?: Record<string, string> };
