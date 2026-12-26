import type { LicenseSlug } from './model-library.model';

/**
 * The Khronos glTF-Sample-Assets models that can be used as objects in a home, hand checked against each model's README (`Legal` section) on
 * 2026-12-26. Only models with a binary glTF whose README licenses everything under CC0 1.0 or CC BY 4.0 are listed; a model that mixes the two
 * is listed as `by` (the stricter one). The Khronos, 3D Commerce, glTF, UX3D and Cesium "Trademark or Logo" lines that the READMEs mark as
 * "Non-copyrightable logo" do not change the licence of the model.
 *
 * Left out because of the licence:
 * - DamagedHelmet: an earlier version is CC BY-NC 4.0.
 * - Duck: SCEA Shared Source License. BrainStem: Poser EULA. VirtualCity: 3DRT testing licence.
 * - DragonAttenuation, DragonDispersion: Stanford Graphics Library licence.
 * - PlaysetLightTest: CC BY-NC-SA 4.0.
 * - ChronographWatch: lists a copyrightable DGG logo.
 * Left out because they are test or specification models, not objects for a room: every `*Test`, `Compare*`, `Triangle*`, `Simple*`, `Box*`,
 * `Animated*`, `Scatter*` samples other than the two plants, `Transmission*`, `Texture*`, `Morph*`, `Normal*`, `Metal*`, cubes, spheres and
 * light probes, and the rigged and skinned samples (CesiumMan, RiggedFigure, CesiumMilkTruck, BarramundiFish, Corset, ...).
 * Left out because they have no binary glTF: AnimatedCube, BoomBoxWithAxes (only .gltf variants).
 */
export type KhronosEntry = {
  /** The folder name in the repository, also the model's uid. */
  name: string;
  label: string;
  tags: string[];
  file: 'glTF-Binary' | 'glTF-Embedded';
  license: Extract<LicenseSlug, 'cc0' | 'by'>;
  /** Who the README credits (names joined with a comma). */
  author: string;
  /** The screenshot is a `.png` (the others are `screenshot.jpg`). */
  png?: true;
};

export const KHRONOS_RAW =
  'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models';
export const KHRONOS_PAGE = 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models';

export const KHRONOS_INDEX: readonly KhronosEntry[] = [
  {
    name: 'AntiqueCamera',
    label: 'Antique Camera',
    tags: ['camera', 'antique', 'vintage', 'photo'],
    file: 'glTF-Binary',
    license: 'cc0',
    author: 'Maximillan Kamps',
  },
  {
    name: 'Avocado',
    label: 'Avocado',
    tags: ['avocado', 'fruit', 'food', 'kitchen'],
    file: 'glTF-Binary',
    license: 'cc0',
    author: 'Microsoft',
  },
  {
    name: 'BoomBox',
    label: 'Boom Box',
    tags: ['boombox', 'radio', 'stereo', 'speaker', 'music'],
    file: 'glTF-Binary',
    license: 'cc0',
    author: 'Microsoft',
  },
  {
    name: 'DiffuseTransmissionTeacup',
    label: 'Diffuse Transmission Teacup',
    tags: ['teacup', 'tea', 'cup', 'kitchen'],
    file: 'glTF-Binary',
    license: 'cc0',
    author: 'Polyhaven.com, Eric Chadwick',
  },
  {
    name: 'GlassVaseFlowers',
    label: 'Glass Vase with Flowers',
    tags: ['vase', 'flowers', 'plant', 'glass', 'decor'],
    file: 'glTF-Binary',
    license: 'cc0',
    author: 'Eric Chadwick, Rico Cilliers',
  },
  {
    name: 'Lantern',
    label: 'Lantern',
    tags: ['lantern', 'lamp', 'light'],
    file: 'glTF-Binary',
    license: 'cc0',
    author: 'sbtron, Frank Galligan',
  },
  {
    name: 'SheenChair',
    label: 'Sheen Chair',
    tags: ['chair', 'seat', 'furniture'],
    file: 'glTF-Binary',
    license: 'cc0',
    author: 'Eric Chadwick',
  },
  {
    name: 'ToyCar',
    label: 'Toy Car',
    tags: ['toy', 'car'],
    file: 'glTF-Binary',
    license: 'cc0',
    author: 'Guido Odendahl, Eric Chadwick',
  },
  {
    name: 'WaterBottle',
    label: 'Water Bottle',
    tags: ['bottle', 'water', 'kitchen'],
    file: 'glTF-Binary',
    license: 'cc0',
    author: 'Microsoft',
  },
  {
    name: 'ScatteringSkull',
    label: 'Skull',
    tags: ['skull', 'decor'],
    file: 'glTF-Binary',
    license: 'cc0',
    author: 'Vladimir Petkovic',
  },
  {
    name: 'SheenWoodLeatherSofa',
    label: 'Sheen Wood Leather Sofa',
    tags: ['sofa', 'couch', 'seat', 'furniture', 'leather'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick, Fran Calvente',
  },
  {
    name: 'Fox',
    label: 'Fox',
    tags: ['fox', 'animal'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'PixelMannen, tomkranis, @AsoboStudio and @scurest',
  },
  {
    name: 'TrafficCone',
    label: 'Traffic Cone',
    tags: ['traffic', 'cone'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'hinndia, Rob Tuytel',
  },
  {
    name: 'DiffuseTransmissionPlant',
    label: 'Diffuse Transmission Plant',
    tags: ['plant', 'leaves', 'decor'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick, Rico Cilliers',
  },
  {
    name: 'ScatterPlant',
    label: 'ScatterPlant',
    tags: ['plant', 'leaves', 'decor'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick, Rico Cilliers',
  },
  {
    name: 'AnisotropyBarnLamp',
    label: 'Anisotropy Barn Lamp',
    tags: ['lamp', 'light', 'barn'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick',
  },
  {
    name: 'ChairDamaskPurplegold',
    label: 'Chair Damask Purplegold',
    tags: ['chair', 'seat', 'furniture', 'damask'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick',
  },
  {
    name: 'CarConcept',
    label: 'Car Concept',
    tags: ['car', 'vehicle'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick',
  },
  {
    name: 'CommercialRefrigerator',
    label: 'Commercial Refrigerator',
    tags: ['refrigerator', 'fridge', 'kitchen'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick, Sean Thomas',
  },
  {
    name: 'GlamVelvetSofa',
    label: 'GlamVelvetSofa',
    tags: ['sofa', 'couch', 'seat', 'furniture', 'velvet'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick',
  },
  {
    name: 'GlassBrokenWindow',
    label: 'Glass Broken Window',
    tags: ['window', 'glass', 'broken'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick',
  },
  {
    name: 'GlassHurricaneCandleHolder',
    label: 'Glass Hurricane Candle Holder',
    tags: ['candle', 'holder', 'glass', 'decor', 'light'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick',
  },
  {
    name: 'IridescenceLamp',
    label: 'Iridescence Lamp',
    tags: ['lamp', 'light'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick',
  },
  {
    name: 'IridescentDishWithOlives',
    label: 'Iridescent Dish with Olives',
    tags: ['dish', 'olives', 'bowl', 'kitchen', 'food'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick',
  },
  {
    name: 'LightsPunctualLamp',
    label: 'Lamp with Punctual Lights',
    tags: ['lamp', 'light'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'DGG',
    png: true,
  },
  {
    name: 'MaterialsVariantsShoe',
    label: 'Materials Variants Shoe',
    tags: ['shoe', 'sneaker'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Shopify',
  },
  {
    name: 'MosquitoInAmber',
    label: 'Mosquito In Amber',
    tags: ['mosquito', 'amber', 'decor'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Loic Norgeot, Sketchfab',
  },
  {
    name: 'PotOfCoals',
    label: 'PotOfCoals',
    tags: ['pot', 'coals', 'fire'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick',
  },
  {
    name: 'SpecularSilkPouf',
    label: 'Specular Silk Pouf',
    tags: ['pouf', 'ottoman', 'seat', 'furniture', 'silk'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick',
  },
  {
    name: 'SunglassesKhronos',
    label: 'Sunglasses Khronos',
    tags: ['sunglasses', 'glasses'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick',
  },
  {
    name: 'ScatterAnemone',
    label: 'ScatterAnemone',
    tags: ['anemone', 'plant', 'flower', 'decor'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Eric Chadwick',
  },
  {
    name: 'ABeautifulGame',
    label: 'A Beautiful Game',
    tags: ['chess', 'game', 'board'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'MaterialX Project, Ed Mackey',
  },
  {
    name: 'IridescenceAbalone',
    label: 'IridescenceAbalone',
    tags: ['abalone', 'shell', 'decor'],
    file: 'glTF-Binary',
    license: 'by',
    author: 'Abby Crawford, Eric Chadwick',
  },
];
