export const MEDIA_PLAYER_ENTITY = /^media_player\.[a-z0-9_]+$/;
/** Only Home Assistant's own artwork proxies are ever followed. */
export const ARTWORK_PATH =
  /^\/api\/(media_player_proxy|image_proxy)\/[A-Za-z0-9_.\-]+(\?[A-Za-z0-9_.\-=&%]*)?$/;

/** The `entity_picture` of a Home Assistant state object when it is one of the proxy paths we follow, else undefined. */
export function artworkPathOf(state: unknown): string | undefined {
  const attrs =
    state &&
    typeof state === 'object' &&
    'attributes' in state &&
    state.attributes &&
    typeof state.attributes === 'object'
      ? state.attributes
      : {};
  const picture = 'entity_picture' in attrs ? attrs.entity_picture : undefined;
  return typeof picture === 'string' && ARTWORK_PATH.test(picture) ? picture : undefined;
}
