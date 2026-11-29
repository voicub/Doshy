import { isAllowedGuestRequest } from '@/features/guests/domain/guest-fetch.utils';

let installed = false;

/** Wrap `window.fetch` so that only allowed requests go out. Call once, before the guest page asks for anything (a second call does nothing). */
export function installGuestFetch(token: string): void {
  if (installed) return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!isAllowedGuestRequest(url, location.origin, token)) {
      console.warn(
        'Doshy guest page: blocked a request that is not part of viewing:',
        url.replace(/^[a-z]+:\/\/[^/]+/i, '').split('?')[0],
      );
      return Promise.reject(
        new TypeError("Blocked: the guest page may only ask for its own link's data."),
      );
    }
    return original(input, init);
  };
}
