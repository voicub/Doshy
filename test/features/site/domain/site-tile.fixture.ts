/** The first bytes of a JPEG: enough for the sniffing the app does (it never decodes the picture). */
export const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6]);
/** Not a picture. */
export const JUNK = new TextEncoder().encode('<html>slow down</html>');
