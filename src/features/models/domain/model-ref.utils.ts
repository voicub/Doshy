const UID = /(?<![a-f0-9])[a-f0-9]{32}(?![a-f0-9])/i;

/**
 * The Sketchfab model id inside pasted text (a model link such as `https://sketchfab.com/3d-models/sofa-<id>`, an embed link or the bare id), lower case;
 * null when the text holds none. Only a full 32 character id counts, so a search word never matches.
 */
export function parseModelRef(text: string): string | null {
  const m = UID.exec(text.trim());
  return m ? m[0].toLowerCase() : null;
}
