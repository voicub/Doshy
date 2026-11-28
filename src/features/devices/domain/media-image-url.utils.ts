import { currentHome } from '@/core/services/home-assistant/ha-home.utils';

/** Poster / thumbnail of a media_player, proxied by our server (the HA token never reaches the browser). Pass the entity's `entity_picture` as `v` to refetch when the artwork changes. */
export const mediaImageUrl = (entityId: string, v?: string): string => {
  const home = currentHome(); // an <img> cannot send the X-Doshy-Home header: the address names the home instead (and so never reuses another home's cached picture)
  return `/api/ha/media-image?entity=${encodeURIComponent(entityId)}${v ? `&v=${encodeURIComponent(v)}` : ''}${home ? `&home=${home}` : ''}`;
};
