/** The disk cache of the city source: one gzipped OBJ per `cityKey`, kept 30 days, the folder capped (oldest files out first). */
export interface ISiteCityCache {
  /** The cached gzip bytes, or undefined when there is none, it expired, or the file is not gzip. */
  read(key: string, now: number): Promise<Uint8Array | undefined>;
  /** Keeps the bytes atomically, after deleting the oldest files that would push the folder over the cap. Throws when the disk cannot be written. */
  write(key: string, bytes: Uint8Array): Promise<void>;
}
