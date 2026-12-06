/**
 * The sentence for a picture that could not be opened. `openPicture` throws Errors whose text is written for people (src/features/floor-photo/data/floor-photo-image.service.ts);
 * the browser's own DOMException / TypeError / RangeError from drawing or decoding are not, so they get `fallback`. Never the raw text.
 */
export function pictureProblemText(
  e: unknown,
  fallback = 'This picture could not be opened. Try a JPG or PNG.',
): string {
  const own =
    e instanceof Error &&
    !(e instanceof DOMException || e instanceof TypeError || e instanceof RangeError);
  return own && e.message ? e.message : fallback;
}
