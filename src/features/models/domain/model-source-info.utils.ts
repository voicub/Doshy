import type { LicenseSlug } from './model-library.model';
import type { ModelSourceId, SearchSourceId, SourceChoice, SourceInfo } from './model-source.model';

const FREE: readonly LicenseSlug[] = ['cc0', 'by', 'by-sa'];

/**
 * The facts about each library the finder searches, in chip order (docs/model-sources.md has the research behind them: what each library's terms
 * ask for and why the others were left out). Pure data, the same on the server and in the browser; whether a key is set comes from `/api/models/status`.
 */
export const MODEL_SOURCES: readonly SourceInfo[] = [
  {
    id: 'sketchfab',
    label: 'Sketchfab',
    blurb: 'The biggest library: furniture, doors, lamps. Downloads need your own free token.',
    needsKey: true,
    licenses: FREE,
    credit: {
      text: 'Downloadable models are provided by Sketchfab',
      linkText: 'sketchfab.com',
      url: 'https://sketchfab.com',
    },
    key: {
      getUrl: 'https://sketchfab.com/settings/password',
      getLabel: 'sketchfab.com/settings/password',
      env: 'SKETCHFAB_TOKEN',
      addonOption: 'Sketchfab API token',
      steps: [
        'Create a free Sketchfab account (sketchfab.com).',
        'Open sketchfab.com/settings/password and copy your API token.',
        'Put it in the "Sketchfab API token" option of the Doshy add-on, or add SKETCHFAB_TOKEN=your-token to the .env.local file next to package.json.',
        'Restart Doshy, then press Check again.',
      ],
    },
    terms: 'https://sketchfab.com/developers/terms',
  },
  {
    id: 'polyhaven',
    label: 'Poly Haven',
    blurb: 'About 500 careful CC0 models (furniture, lamps, plants, props). No key needed.',
    needsKey: false,
    licenses: ['cc0'],
    credit: {
      text: 'Powered by Poly Haven',
      linkText: 'polyhaven.com',
      url: 'https://polyhaven.com',
    },
    terms: 'https://github.com/Poly-Haven/Public-API/blob/master/ToS.md',
  },
  {
    id: 'polypizza',
    label: 'Poly Pizza',
    blurb:
      'Thousands of low-poly CC0 and CC BY models (Kenney, Quaternius and more). Needs a free key.',
    needsKey: true,
    licenses: ['cc0', 'by'],
    credit: {
      text: 'Models provided by Poly Pizza',
      linkText: 'poly.pizza',
      url: 'https://poly.pizza',
    },
    key: {
      getUrl: 'https://poly.pizza/settings/api',
      getLabel: 'poly.pizza/settings/api',
      env: 'POLY_PIZZA_KEY',
      addonOption: 'Poly Pizza API key',
      steps: [
        'Create a free account at poly.pizza.',
        'Open poly.pizza/settings/api, create an app and copy its API key.',
        'Put it in the "Poly Pizza API key" option of the Doshy add-on, or add POLY_PIZZA_KEY=your-key to the .env.local file next to package.json.',
        'Restart Doshy, then press Check again.',
      ],
    },
    terms: 'https://poly.pizza/docs/api/v1.1',
  },
  {
    id: 'smithsonian',
    label: 'Smithsonian',
    blurb: 'Museum objects scanned in 3D (chairs, tables, vases), CC0. Heavy files. No key needed.',
    needsKey: false,
    licenses: ['cc0'],
    credit: {
      text: 'Smithsonian Open Access, 3D models from the Smithsonian Institution',
      linkText: '3d.si.edu',
      url: 'https://3d.si.edu',
    },
    terms: 'https://www.si.edu/openaccess',
  },
  {
    id: 'khronos',
    label: 'Khronos samples',
    blurb: 'The glTF sample models (chairs, lamps, props), CC0 and CC BY. A small, clean set.',
    needsKey: false,
    licenses: ['cc0', 'by'],
    credit: {
      text: 'glTF Sample Assets by the Khronos Group and their authors',
      linkText: 'github.com/KhronosGroup/glTF-Sample-Assets',
      url: 'https://github.com/KhronosGroup/glTF-Sample-Assets',
    },
    terms: 'https://github.com/KhronosGroup/glTF-Sample-Assets',
  },
  {
    id: 'nasa',
    label: 'NASA',
    blurb: 'Spacecraft and rovers from NASA 3D Resources. Public domain in the US. No key needed.',
    needsKey: false,
    licenses: ['pd'],
    credit: {
      text: 'Models from NASA 3D Resources; NASA does not endorse this app',
      linkText: 'github.com/nasa/NASA-3D-Resources',
      url: 'https://github.com/nasa/NASA-3D-Resources',
    },
    terms: 'https://www.nasa.gov/nasa-brand-center/images-and-media/',
  },
  {
    id: 'url',
    label: 'From a link',
    blurb:
      'Paste a direct .glb, .gltf or .zip link, or a page of Poly Haven, Poly Pizza or Smithsonian.',
    needsKey: false,
    licenses: ['cc0', 'by', 'by-sa', 'pd', 'other'],
    credit: null,
    terms: '',
  },
  {
    id: 'file',
    label: 'From my computer',
    blurb:
      'Choose or drop a .glb, .gltf (with its .bin and pictures, or the whole folder) or .zip. It is checked, shrunk to the detail below and kept on your Doshy server.',
    needsKey: false,
    licenses: ['cc0', 'by', 'by-sa', 'pd', 'other'],
    credit: null,
    terms: '',
  },
];

export const sourceInfo = (id: ModelSourceId): SourceInfo =>
  MODEL_SOURCES.find((s) => s.id === id) ?? MODEL_SOURCES[0];

export const isModelSourceId = (v: unknown): v is ModelSourceId =>
  MODEL_SOURCES.some((s) => s.id === v);

/** `all` or one of the searchable libraries (not "From a link"). */
export const isSearchChoice = (v: unknown): v is SourceChoice =>
  v === 'all' || SEARCH_SOURCE_IDS.some((id) => id === v);

/** The chips of a search: "All" and every library that can be searched (not "From a link"). */
export const SEARCH_SOURCE_IDS: readonly SearchSourceId[] = [
  'sketchfab',
  'polyhaven',
  'polypizza',
  'smithsonian',
  'khronos',
  'nasa',
];
