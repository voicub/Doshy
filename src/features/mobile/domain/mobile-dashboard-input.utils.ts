import { isRecord } from '@/core/utils/guards.utils';
import { HttpError } from '@/core/services/http/http.errors';
import { isHomeId } from '@/core/services/home-assistant/ha-connections.utils';
import { badRequest, isCount } from '@/core/services/db/validate.utils';
import {
  cleanAccent,
  cleanColumns,
  cleanDensity,
  cleanLayout,
  cleanMobileIcon,
  cleanMobileName,
  cleanMobileStyle,
  cleanMobileTabs,
  cleanMotion,
  cleanView,
  type MobileConfig,
} from './mobile-dashboard.model';
import { MAX_LOOK_BYTES, cleanLook } from './mobile-look.model';
import { MOBILE_TEMPLATES, isTemplateId, type MobileTemplateId } from './mobile-templates.utils';

/** What the requests of /api/db/mobile may carry (docs/mobile.md): pure checks, so the use case and its tests need no database. */

/** 404 for a dashboard that does not exist (any more). */
export const mobileNotFound = () =>
  new HttpError(404, 'not_found', 'That mobile dashboard does not exist (any more).');

/** `<id>` from a URL: digits only, else 404 (it can never name a dashboard). */
export function parseMobileId(raw: string): number {
  if (!/^[1-9]\d{0,9}$/.test(raw)) throw mobileNotFound();
  return Number(raw);
}

const asHome = (raw: unknown): string | null => {
  if (raw === null || raw === '' || raw === 'main') return null;
  if (!isHomeId(raw)) throw badRequest('That home is not set up (any more).');
  return raw;
};
const asPlan = (raw: unknown): number | null => {
  if (raw === null) return null;
  if (!isCount(raw, Number.MAX_SAFE_INTEGER) || raw < 1)
    throw badRequest('Say which plan to link, or none.');
  return raw;
};
const asName = (raw: unknown): string => {
  const name = cleanMobileName(raw);
  if (!name) throw badRequest('Give the dashboard a name.');
  return name;
};

export type NewMobile = {
  name?: string;
  template: MobileTemplateId;
  planId: number | null;
  haConnection: string | null;
};

/** POST body `{ name?, template?, planId?, haConnection? }`. */
export function parseMobileCreate(body: unknown): NewMobile {
  if (!isRecord(body)) throw badRequest('Expected an object.');
  if (body.template !== undefined && !isTemplateId(body.template))
    throw badRequest(`Pick a start: ${MOBILE_TEMPLATES.map((t) => t.id).join(', ')}.`);
  return {
    ...(body.name !== undefined ? { name: asName(body.name) } : {}),
    template: isTemplateId(body.template) ? body.template : 'blank',
    planId: body.planId === undefined ? null : asPlan(body.planId),
    haConnection: body.haConnection === undefined ? null : asHome(body.haConnection),
  };
}

export type MobilePatch = {
  name?: string;
  icon?: string;
  columns?: 1 | 2 | 3 | 4;
  planId?: number | null;
  haConnection?: string | null;
  accent?: MobileConfig['accent'];
  view?: MobileConfig['view'];
  density?: MobileConfig['density'];
  tabs?: MobileConfig['tabs'];
  layout?: MobileConfig['layout'];
  style?: MobileConfig['style'];
  motion?: MobileConfig['motion'];
  /** `null` = remove the look (back to the default preset) */
  look?: MobileConfig['look'] | null;
};

/** PUT body `{ baseRev, name?, icon?, columns?, planId?, haConnection?, accent?, density?, view?, tabs?, layout?, style?, motion?, look? (null removes it) }`. Wrong shapes are refused; `tabs` is cleaned (unknown kinds dropped, lists bounded, at least one tab). */
export function parseMobilePatch(body: unknown): { baseRev: number; patch: MobilePatch } {
  if (!isRecord(body) || !isCount(body.baseRev, Number.MAX_SAFE_INTEGER))
    throw badRequest('Send the revision you last saw (baseRev).');
  const patch: MobilePatch = {};
  if (body.name !== undefined) patch.name = asName(body.name);
  if (body.icon !== undefined) {
    if (typeof body.icon !== 'string' || cleanMobileIcon(body.icon) !== body.icon)
      throw badRequest('That icon is not allowed.');
    patch.icon = body.icon;
  }
  if (body.columns !== undefined) {
    if (cleanColumns(body.columns) !== body.columns) throw badRequest('Columns are 1 to 4.');
    patch.columns = cleanColumns(body.columns);
  }
  if (body.planId !== undefined) patch.planId = asPlan(body.planId);
  if (body.haConnection !== undefined) patch.haConnection = asHome(body.haConnection);
  if (body.accent !== undefined) {
    if (cleanAccent(body.accent) !== body.accent)
      throw badRequest('That accent is not one of the choices.');
    patch.accent = cleanAccent(body.accent);
  }
  if (body.view !== undefined) {
    if (cleanView(body.view) !== body.view) throw badRequest('View is cards, table or both.');
    patch.view = cleanView(body.view);
  }
  if (body.density !== undefined) {
    if (cleanDensity(body.density) !== body.density)
      throw badRequest('Density is comfortable or compact.');
    patch.density = cleanDensity(body.density);
  }
  if (body.tabs !== undefined) {
    if (!Array.isArray(body.tabs)) throw badRequest('Tabs must be a list.');
    const tabs = cleanMobileTabs(body.tabs);
    if (!tabs.length) throw badRequest('A dashboard needs at least one tab.');
    patch.tabs = tabs;
  }
  if (body.layout !== undefined) {
    if (cleanLayout(body.layout) !== body.layout) throw badRequest('Layout is tabs or split.');
    patch.layout = cleanLayout(body.layout);
  }
  if (body.motion !== undefined) {
    if (cleanMotion(body.motion) !== body.motion) throw badRequest('Motion is full, calm or off.');
    patch.motion = cleanMotion(body.motion);
  }
  if (body.style !== undefined) {
    if (typeof body.style !== 'object' || body.style === null || Array.isArray(body.style))
      throw badRequest('Style must be an object.');
    patch.style = cleanMobileStyle(body.style);
  }
  if (body.look !== undefined) {
    if (body.look === null) patch.look = null;
    else {
      if (!isRecord(body.look)) throw badRequest('Look must be an object.');
      if (JSON.stringify(body.look).length > MAX_LOOK_BYTES * 2)
        throw badRequest('That look is too big.');
      patch.look = cleanLook(body.look);
    }
  }
  return { baseRev: body.baseRev, patch };
}

/** DELETE body `{ confirm: true }`: a delete is never a stray request. */
export function requireConfirm(body: unknown): void {
  if (!isRecord(body) || body.confirm !== true) throw badRequest('Confirm the delete.');
}
