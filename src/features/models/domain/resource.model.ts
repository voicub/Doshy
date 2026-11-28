/** A stored file's details (the contents are read separately: they can be megabytes). */
export type ResourceInfo = {
  id: string;
  kind: string;
  name: string;
  mime: string;
  size: number;
  hash: string;
  meta: unknown;
  createdAt: number;
};

/** A file to keep. `name` and `meta` come from the request and are cleaned before they are stored. */
export type NewResource = {
  id: string;
  kind: string;
  name?: unknown;
  mime: string;
  meta?: unknown;
  data: Uint8Array;
};

/** What `put` reports: the stored details, and whether the same contents were already there under another id. */
export type PutResource = ResourceInfo & { deduped: boolean };

export type StoredResource = { info: ResourceInfo; data: Uint8Array };

export type ResourceTotals = { count: number; bytes: number; limit: number };

/** The id, kind, name and details a request names its file with (the file itself comes after). */
export type ResourceHead = { id: string; kind: string; name: string | null; meta: unknown };
