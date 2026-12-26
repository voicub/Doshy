// "From my computer": what a chosen or dropped set of files is, before anything is read or sent. Pure (names, sizes and the first bytes in; a plan or a plain
// sentence out), shared by the browser (the picker, the drop) and the server (the same size cap). The server then runs the same checks and cleaning as for any
// download (`buildImport`, `glb.utils.ts`).
import { list, obj } from './untrusted-json.utils';

/** The biggest file (or set of files) read from this computer, in bytes. The browser refuses more before sending, the route answers 413 for more. */
export const MAX_LOCAL_BYTES = 100 * 1024 * 1024;

/** What a model file is, read from its first bytes (never from its name). */
export type ModelFileKind = 'glb' | 'gltf' | 'zip';

/** A chosen file as the planner needs it: `path` is the folder path when a folder was chosen or dropped, else the name. */
export type ChosenFile = { name: string; path: string; size: number };

const BYTE_ORDER_MARK_AND_SPACE = [0x20, 0x0a, 0x0d, 0x09, 0xef, 0xbb, 0xbf];
const MODEL_EXT = /\.(glb|gltf|zip)$/i;
const COMPANION_EXT = /\.(bin|png|jpe?g|webp)$/i;
const JUNK = /(^|\/)(\.[^/]*|__MACOSX|thumbs\.db|desktop\.ini)(\/|$)/i;

const mb = (n: number) => Math.max(1, Math.round(n / 1024 / 1024));
const CAP_MB = mb(MAX_LOCAL_BYTES);

/** `glb` for the binary glTF magic, `zip` for a zip header, `gltf` for JSON text; null for anything else (an FBX, a picture, a page of HTML). */
export function sniffModel(head: Uint8Array): ModelFileKind | null {
  if (
    head.length >= 12 &&
    head[0] === 0x67 &&
    head[1] === 0x6c &&
    head[2] === 0x54 &&
    head[3] === 0x46
  )
    return 'glb';
  if (
    head.length >= 4 &&
    head[0] === 0x50 &&
    head[1] === 0x4b &&
    head[2] === 0x03 &&
    head[3] === 0x04
  )
    return 'zip';
  const first = head.findIndex((c) => !BYTE_ORDER_MARK_AND_SPACE.includes(c));
  return first >= 0 && head[first] === 0x7b ? 'gltf' : null;
}

/** The kind a file name claims (`.glb`, `.gltf` or `.zip`), or null. */
export function nameKind(name: string): ModelFileKind | null {
  const m = MODEL_EXT.exec(name);
  return m ? (m[1].toLowerCase() as ModelFileKind) : null;
}

/** The sentence for a first block of a chosen file that does not start like the kind its name says, or null when it does. */
export function headProblem(name: string, head: Uint8Array): string | null {
  const claimed = nameKind(name);
  const real = sniffModel(head);
  if (claimed && real === claimed) return null;
  if (real === 'gltf' && claimed === null) return null;
  return claimed
    ? `"${name}" is not a real ${claimed === 'zip' ? 'zip' : `.${claimed}`} file: it does not start like one, so it may be damaged or another kind of file renamed.`
    : `"${name}" is not a 3D model Doshy can read.`;
}

export type ModelFilePlan = {
  /** The .glb, .gltf or .zip to send. */
  main: ChosenFile;
  /** Everything else chosen: pictures and .bin files a .gltf may point to (the others are never used). */
  extras: ChosenFile[];
};

const extOf = (name: string) => /\.([^./]+)$/.exec(name)?.[1].toLowerCase() ?? '';

/** Which of the chosen files is the model, or the plain sentence that says what to choose instead. Hidden and system files (`.DS_Store`, `__MACOSX`) are ignored. */
export function planModelFiles(
  chosen: readonly ChosenFile[],
): ModelFilePlan | { error: string; big?: true } {
  const files = chosen.filter((f) => !JUNK.test(f.path));
  if (!files.length) return { error: `Choose a .glb, .gltf or .zip file (up to ${CAP_MB} MB).` };
  const models = files.filter((f) => nameKind(f.name));
  if (models.length === 0) {
    const only = files.length === 1 ? files[0] : null;
    if (only && !COMPANION_EXT.test(only.name))
      return {
        error: `"${only.name}" is a .${extOf(only.name) || 'unknown'} file. Doshy reads .glb, .gltf and .zip models. Export or convert it to .glb first (Blender: File, Export, glTF 2.0).`,
      };
    return {
      error: 'There is no .glb, .gltf or .zip model among these files. Choose the model file too.',
    };
  }
  if (models.length > 1)
    return {
      error: `These files hold ${models.length} models (${models
        .slice(0, 3)
        .map((f) => f.name)
        .join(', ')}${models.length > 3 ? ', ...' : ''}). Add one model at a time.`,
    };
  const main = models[0];
  if (main.size === 0) return { error: `"${main.name}" is empty.` };
  if (main.size > MAX_LOCAL_BYTES) return { error: tooBig(main.name, main.size), big: true };
  return { main, extras: files.filter((f) => f !== main && COMPANION_EXT.test(f.name)) };
}

/** "scene.glb is 140 MB. Doshy reads files up to 100 MB: export it with smaller textures or fewer polygons." */
export const tooBig = (name: string, size: number): string =>
  `"${name}" is ${mb(size)} MB. Doshy reads model files up to ${CAP_MB} MB. Export it with smaller textures or fewer polygons and try again.`;

/** One file a .gltf points to, and where it goes in the zip (the address as the .gltf writes it, decoded). */
export type GltfEntry = { name: string; file: ChosenFile };

const norm = (p: string) => p.replaceAll('\\', '/').replace(/^\.\//, '');
const decode = (uri: string): string | null => {
  try {
    return norm(decodeURIComponent(uri));
  } catch {
    return null;
  }
};

/** The files (not `data:` addresses) a parsed .gltf names, buffers first. */
export function gltfUris(json: unknown): string[] {
  const root = obj(json);
  return [...list(root.buffers), ...list(root.images)]
    .map((item) => obj(item).uri)
    .filter((uri): uri is string => typeof uri === 'string' && !uri.startsWith('data:'));
}

/**
 * Pairs every file a .gltf names with a chosen file: the same path first (a dropped folder), else the same file name (several files selected together). A name
 * can be given in a different letter case. A file that was not chosen is listed in `missing`, one that points outside the model is a refusal.
 */
export function planGltfFiles(
  json: unknown,
  extras: readonly ChosenFile[],
  budget = MAX_LOCAL_BYTES,
): { entries: GltfEntry[] } | { error: string; big?: true } {
  const entries = new Map<string, GltfEntry>();
  const missing: string[] = [];
  let total = 0;
  for (const raw of gltfUris(json)) {
    const uri = decode(raw);
    if (
      uri === null ||
      /^[a-z][a-z0-9+.-]*:/i.test(uri) ||
      uri.startsWith('/') ||
      uri.split('/').includes('..')
    )
      return {
        error:
          'This .gltf points to files outside itself, so it cannot be used. Export it again as a .glb.',
      };
    if (entries.has(uri)) continue;
    const lower = uri.toLowerCase();
    const base = lower.slice(lower.lastIndexOf('/') + 1);
    const file =
      extras.find(
        (f) =>
          norm(f.path).toLowerCase().endsWith(`/${lower}`) || norm(f.path).toLowerCase() === lower,
      ) ?? extras.find((f) => f.name.toLowerCase() === base);
    if (!file) {
      missing.push(uri.slice(uri.lastIndexOf('/') + 1));
      continue;
    }
    total += file.size;
    entries.set(uri, { name: uri, file });
  }
  if (missing.length)
    return {
      error: `This .gltf needs ${missing.length === 1 ? 'a file' : 'files'} that ${missing.length === 1 ? 'was' : 'were'} not chosen: ${[...new Set(missing)].slice(0, 4).join(', ')}${missing.length > 4 ? ', ...' : ''}. Choose them together with the .gltf, choose the whole folder, or use a .zip or a single .glb.`,
    };
  if (total > budget)
    return {
      error: `The files of this model are ${mb(total)} MB together. Doshy reads up to ${CAP_MB} MB.`,
      big: true,
    };
  return { entries: [...entries.values()] };
}
