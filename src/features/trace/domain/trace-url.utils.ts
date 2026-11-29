/** The stored picture's address. The route answers with the stored type and an ETag, so the browser re-checks cheaply instead of downloading again. */
export const traceUrl = (resourceId: string): string =>
  `/api/db/resources/${encodeURIComponent(resourceId)}`;
