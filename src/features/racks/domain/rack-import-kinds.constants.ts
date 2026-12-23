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
