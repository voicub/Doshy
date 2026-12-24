// What the rack importer knows besides its table (rack-import-table.constants.ts): the catalog kinds it may guess, the area and maker words, and the shape of a table row.
// Every id here is a real catalog kind with `Def.gear` (a test checks it against CATALOG).
import type { RackWidth } from './rack.model';
import type { EntityRole } from './rack-role-words.constants';
import type { Sized } from './rack-import-size.utils';

export type Confidence = 'high' | 'medium' | 'low';

/** Every kind the importer can return, the table rows and the sized families (switch by ports and PoE, NAS by bays, server by U, UPS, PDU). */
export const KIND_IDS: readonly string[] = [
  'rg_server_1u',
  'rg_server_2u',
  'rg_server_3u',
  'rg_server_4u',
  'rg_minipc_half_1u',
  'rg_router_1u',
  'rg_switch_8',
  'rg_switch_8_poe',
  'rg_switch_16',
  'rg_switch_16_poe',
  'rg_switch_24',
  'rg_switch_24_poe',
  'rg_switch_48',
  'rg_switch_48_poe',
  'rg_nas_2u_8bay',
  'rg_nas_2u_12bay',
  'rg_nas_4u_24bay',
  'rg_ups_2u',
  'rg_ups_3u',
  'rg_pdu_1u_8',
  'rg_pdu_0u_12',
  'rg_pi_tray_19',
  'rg_ap_tray_1u',
  'rg_unknown_1u',
];

/** Area names that make a device a rack candidate even when its words say nothing (whole words, any of them). */
export const HOMELAB_AREA_WORDS: readonly string[] = [
  'homelab',
  'lab',
  'server',
  'servers',
  'rack',
  'network',
  'networking',
  'garage',
  'comms',
  'cabinet',
  'datacenter',
];

/** Manufacturers whose gear is network gear. */
export const NETWORK_BRANDS =
  /\b(ubiquiti|unifi|mikrotik|routerboard|tp link|tplink|netgear|cisco|aruba|zyxel|fortinet|opnsense|pfsense|d link|ruckus|draytek|juniper|engenius|linksys|sophos|avm)\b/;

/** At most this many ports are linked automatically; a bigger port set stays in the list of other entities (a half linked set would show a wrong "ports up"). */
export const PORT_BUDGET = 6;

/** Words in an id that say a reading is the size or the limit of the thing (`thor_max_cpu`), never its live value: such an entity is linked last. */
export const CAPACITY_WORDS: readonly string[] = ['max', 'min', 'limit', 'capacity'];
/** Words of a binary sensor that say the device itself is up (`thor_status`); a link word (`slzb_internet`) comes after a tracker; ports are never the primary. */
export const STATUS_WORDS: readonly string[] = [
  'status',
  'online',
  'connected',
  'connection',
  'running',
  'available',
];
export const LINK_WORDS: readonly string[] = ['internet', 'link', 'uplink'];

/** Entities whose id says they are an attached thing (a UPS on the USB port of a Mac, reported by its phone app), not the device that reports them: they group by their own id. */
export const DETACH_IDS = /(?:^|_)ups(?:_|$)/;

/** Gear roles that sit at the BOTTOM of a rack (heavy: the UPS), the rest is placed from the top. */
export const BOTTOM_ROLES: readonly string[] = ['ups'];

/** Plain names for what a maker calls its product: the first row whose pattern fits the device name wins. The original name stays in the sentence beside it. */
export const NAME_RULES: readonly { match: RegExp; name: string }[] = [
  { match: /^dream machine pro(?:fessional)?$/i, name: 'Dream Machine Pro' },
  { match: /^slzb[ -]?\d/i, name: 'Zigbee coordinator' },
];

export type KindRule = {
  id: string;
  kind: string;
  u: number;
  width: RackWidth;
  face?: 'front' | 'rear';
  /** Plain words for the sentence: "UniFi Dream Machine Pro, 1U router". */
  noun: string;
  ident?: RegExp;
  ids?: RegExp;
  gate?: 'area' | 'brand' | 'either';
  needs?: readonly EntityRole[];
  needsAny?: readonly EntityRole[];
  orDomains?: readonly string[];
  /** The group holds at least / at most this many outlets (switches that say on or off): a single plug is not a PDU. */
  minOutlets?: number;
  maxOutlets?: number;
  byMaker: Confidence;
  byName: Confidence;
  byIds: Confidence;
  /** Picks the exact kind from the words (ports, bays, height) when the row covers a family. Gets the maker and the name. */
  size?: (text: string) => Sized;
  /** One line for the docs and the wizard's "how it guesses" list. */
  doc: string;
};

/** Top of the rack first: the default order the wizard places candidates in, so the router sits at the top and the UPS ends at the bottom. */
export const KIND_ORDER: readonly string[] = [
  'rg_router_1u',
  'rg_switch_48_poe',
  'rg_switch_48',
  'rg_switch_24_poe',
  'rg_switch_24',
  'rg_switch_16_poe',
  'rg_switch_16',
  'rg_switch_8_poe',
  'rg_switch_8',
  'rg_ap_tray_1u',
  'rg_pi_tray_19',
  'rg_unknown_1u',
  'rg_minipc_half_1u',
  'rg_server_1u',
  'rg_server_2u',
  'rg_server_3u',
  'rg_server_4u',
  'rg_nas_2u_8bay',
  'rg_nas_2u_12bay',
  'rg_nas_4u_24bay',
  'rg_pdu_1u_8',
  'rg_pdu_0u_12',
  'rg_ups_2u',
  'rg_ups_3u',
];
