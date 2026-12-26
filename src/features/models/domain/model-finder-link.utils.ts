import { isDirectModelUrl, linkMeta, resolveModelPage } from './model-link.utils';
import type { LinkCredit } from './model-source.model';

export const EMPTY_LINK_CREDIT: LinkCredit = {
  name: '',
  author: '',
  authorUrl: '',
  license: 'cc0',
  licenseLabel: '',
  confirmed: false,
};

/** A page of Poly Haven, Poly Pizza or Smithsonian: the server then uses that library's own credit, so the credit fields are optional. */
export const isLibraryPage = (url: string): boolean => resolveModelPage(url) !== null;

/** The sentence that says what is missing before "From a link" can import, or null when it can. Same rules as the server (`linkMeta`). */
export function linkProblem(url: string, credit: LinkCredit): string | null {
  const link = url.trim();
  if (!link) return 'Paste the link of the model file or page.';
  if (isLibraryPage(link))
    return credit.confirmed ? null : 'Tick the box to say you may use this file.';
  if (!isDirectModelUrl(link))
    return 'Use an https link to a .glb, .gltf or .zip file, or a page of Poly Haven, Poly Pizza or Smithsonian.';
  const meta = linkMeta(link, credit);
  return 'error' in meta ? meta.error : null;
}
