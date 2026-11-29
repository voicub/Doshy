// A last line of defence on the guest page: the page only ever needs its own link's API and Next's static files, so any other request (an owner route a stray bit of
// code might call: /api/db, /api/ha, /api/site, ...) is refused in the browser before it is sent. The server does not rely on this: the owner routes are simply not reachable
// from a guest-only Doshy, and a guest has no authority on them anywhere else. It keeps the guest page honest, and its failures loud in the console.
// The rule is here; src/features/guests/application/guest-fetch.runtime.ts wraps `window.fetch` with it.
import { GUEST_TOKEN } from '@/core/lib/guest-mode.utils';

/** May the guest page (for link `token`) send a request to `url`? Same-origin paths of its own API and Next's files, and data:/blob: addresses (images and models made in the page). */
export function isAllowedGuestRequest(url: string, origin: string, token: string): boolean {
  if (!GUEST_TOKEN.test(token)) return false;
  if (url.startsWith('data:') || url.startsWith('blob:')) return true;
  let u: URL;
  try {
    u = new URL(url, origin);
  } catch {
    return false;
  }
  if (u.origin !== origin || /%2e|%2f|%5c|\\|\.\./i.test(u.pathname)) return false;
  return u.pathname.startsWith(`/api/guest/${token}/`) || u.pathname.startsWith('/_next/');
}
