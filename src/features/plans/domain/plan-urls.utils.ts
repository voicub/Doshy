/** The thumbnail's URL; `thumbRev` (from the plan list) pins it so the browser keeps it for good. */
export const thumbUrl = (id: number, thumbRev: number) =>
  `/api/db/dashboards/${id}/thumb?v=${thumbRev}`;
