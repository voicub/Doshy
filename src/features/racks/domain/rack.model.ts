// The Rack Manager's vocabulary. A rack is a catalog kind with `Def.rack`; its equipment are ordinary plan items (so entity links, device cards and the twin keep
// working) whose `Item.mount` says which rack, which U and which face they are screwed to. The position of a mounted item (x, y, rot, elev) is DERIVED from its
// rack by `syncMounts` (rack-layout.utils.ts) on every plan commit: the rack is the truth, a mounted item's stored position is only a cache.
// Metres everywhere in the model, except the constants named `_MM`.

/** One rack unit and the real 19 inch geometry. */
export const U_MM = 44.45;
export const U_M = U_MM / 1000;
/** Equipment is 0.8 mm shorter than its U so two neighbours never touch. */
export const U_GAP_M = 0.0008;
/** Between the two rails of a 19 inch rack: the faceplate (ears) width. */
export const RAIL_OPENING_M = 0.4826;
/** Clear width between the posts of a 19 inch rack. */
export const USABLE_W_M = 0.45;
/** A 10 inch (mini) rack: faceplate width and clear width. */
export const MINI_RAIL_M = 0.254;
export const MINI_USABLE_M = 0.221;
/** Equipment is usually kept to this many extra entities beside the primary one. */
export const MAX_GEAR_ENTITIES = 12;

/** What width of rack row a piece of equipment needs: a full 19 inch row, a 10 inch row (a mini rack, or centred on a 19 inch row with ears), or one half of a 19 inch row (two side by side). */
export type RackWidth = '19' | '10' | 'half';
export type RackFrame = 'open2' | 'open4' | 'cabinet' | 'wall' | 'mini';
export type RackDoorStyle = 'mesh' | 'glass' | 'solid';

/** What a rack kind is (`Def.rack`). Item frame: footprint centre is 0, front is +z, y is the height above the rack's own floor (or wall bracket). */
export type RackSpec = {
  /** Rack units of capacity. */
  u: number;
  /** Row width: a 19 or a 10 inch rack. */
  width: '19' | '10';
  frame: RackFrame;
  /** Height of the bottom edge of U1 above the floor (plinth, casters, wall bracket). */
  base: number;
  /** Frame above the last U. */
  top: number;
  /** Distance between the front and the rear rail planes: the usable mounting depth. */
  depth: number;
  /** z of the front rail plane in the item frame (the rear rail plane is `front - depth`). */
  front: number;
  /** Doors: absent = none. `sides` = removable side panels. `hinge` = the side the front door's hinge is on, seen from the front. `swing` = a wall enclosure whose whole front swings out. */
  doors?: {
    front?: RackDoorStyle;
    rear?: RackDoorStyle;
    sides?: boolean;
    hinge?: 'left' | 'right';
    swing?: boolean;
  };
  /** Load rating in kg, when declared. */
  maxKg?: number;
};

export type GearRole =
  | 'server'
  | 'router'
  | 'switch'
  | 'patch'
  | 'cable'
  | 'blank'
  | 'shelf'
  | 'ups'
  | 'pdu'
  | 'nas'
  | 'kvm'
  | 'fan'
  | 'fiber'
  | 'pi'
  | 'ap'
  | 'unknown';

/** What an equipment kind is (`Def.gear`). The Def's own w, d, h are the faceplate width, the depth and `u * U_M - U_GAP_M` (a vertical PDU: its length). */
export type GearSpec = {
  role: GearRole;
  /** Height in rack units (1 to 8). 0 = a vertical (0U) piece fixed beside the rails at the rear. */
  u: number;
  width: RackWidth;
  /** Typical draw in watts when nothing is linked (a rough number the stats say is declared, never measured). */
  watts?: number;
  ports?: number;
  /** PoE budget in watts. */
  poe?: number;
  /** Drive bays. */
  drives?: number;
  /** UPS battery energy in watt hours (runtime estimate: wh / load). */
  wh?: number;
  kg?: number;
};

/** Where a piece of equipment is mounted. `u` = the lowest U it occupies (1 = bottom); 0 = a vertical PDU (`slot` 0 left, 1 right, seen from the face). `slot` also picks the half of a half-width row. */
export type Mount = { rack: string; u: number; face?: 'front' | 'rear'; slot?: 0 | 1 };

/** The owner's own words on a piece of equipment or a rack. All optional, bounded (rack-sanitize.utils.ts). `label` is what the front plate and the panel call it. */
export type GearNotes = { label?: string; notes?: string; serial?: string; asset?: string };

/** Where the LED strip inside a rack is drawn. */
export type RackLightStyle = 'perimeter' | 'front-rails' | 'top' | 'all';
/** The interior LED strip: a light (or switch) entity that drives it, where it runs and the colour it shows when the entity gives none (`#rrggbb`). A guest link keeps style and colour, never the entity. */
export type RackLight = { entity?: string; style?: RackLightStyle; color?: string };

/** What only a rack carries: its door contacts (binary sensors or any open/closed entity, never in a guest link), the LED strip and how long a door may stay open before Twin health says so. */
export type RackMeta = { door?: string; rearDoor?: string; alertMin?: number; light?: RackLight };
export const RACK_LIGHT_STYLES: readonly RackLightStyle[] = [
  'perimeter',
  'front-rails',
  'top',
  'all',
];

/** What a service is: a virtual machine, a container, an app (TrueNAS, Docker), a system service (SMB, SSH) or a storage. */
export type ServiceKind = 'vm' | 'container' | 'app' | 'service' | 'storage';
export const SERVICE_KINDS: readonly ServiceKind[] = [
  'vm',
  'container',
  'app',
  'service',
  'storage',
];
/**
 * A service that runs ON a piece of equipment (a Proxmox guest, a TrueNAS app). Not mounted gear: it takes no U and has no mesh. `entity` is its status (running or stopped);
 * `entities` are its readings (CPU, memory, disk, uptime), `note` one short line of the owner's own words.
 */
export type ServiceSpec = {
  label: string;
  kind: ServiceKind;
  entity?: string;
  entities?: string[];
  note?: string;
};
/** At most this many services per device, readings per service, and characters in a service note. */
export const MAX_SERVICES = 24;
export const MAX_SERVICE_ENTITIES = 6;
export const MAX_SERVICE_NOTE = 80;

export const MAX_LABEL = 40;
export const MAX_NOTES = 400;
export const MAX_SERIAL = 40;
