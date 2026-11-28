export type ArtworkAnswer =
  | { kind: 'image'; body: ReadableStream<Uint8Array>; type: string }
  | { kind: 'invalid' }
  | { kind: 'missing' };

/** Artwork of a media_player, fetched with the server's token. Only Home Assistant's own proxy paths are followed. */
export interface IMediaArtworkUseCase {
  /** `?entity=media_player.x` of the request; the home comes from `?home=` too (an <img> cannot send the header). */
  artwork(req: Request): Promise<ArtworkAnswer>;
}
