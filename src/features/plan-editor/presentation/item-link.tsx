'use client';
import { LinkBreakIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { roomAt } from '@/features/plans/domain/geometry.utils';
import { levelIdOf, planOfLevel } from '@/features/plans/domain/levels.utils';
import { TOGGLEABLE, domainOf } from '@/features/devices/domain/ha-state.model';
import { roomAreaIds } from '@/features/devices/domain/ha-areas.utils';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import { useStore } from '@/features/plans/application/plans.store';
import { domainsForCategory, offersWashdata } from '@/features/devices/domain/entity-suggest.utils';
import { familyOf } from '@/features/devices/domain/running.utils';
import { washdataOf } from '@/features/appliances/domain/washdata.utils';
import { useVp } from '@/core/hooks/use-vp';
import EntityPicker from '@/features/devices/presentation/entity-picker';
import { MakeItButton } from '@/features/automations/presentation/make-it-button';
import IconPicker from './icon-picker';
import { domainIcon } from '@/features/devices/domain/domain-icon.utils';
import { WASH_ICON } from '@/features/appliances/domain/wash-icons.constants';
import HudPanel from '@/core/components/ui/hud-panel';
import { closeInspector } from '@/features/plan-editor/application/close-inspector.utils';
import PlugLink from './plug-link';
import WashLine from './wash-line';
import RoomItems from './room-items';
import { VacuumPosition } from './security-options';
import { isWindowCurtain } from '@/features/appliances/domain/curtain.utils';
import CurtainOptions from './curtain-options';
import { securityDomains } from '@/features/devices/domain/security-look.utils';
import { isVacuumKind } from '@/features/ambient/domain/vacuum-grid.utils';
import { utilityDomains } from '@/features/utilities/domain/utilities.utils';
import { deskDomains } from '@/features/standing-desk/domain/desk-height.utils';
import { More } from './link-parts';

const ITEM_DOMAINS = TOGGLEABLE;
const SENSOR_ITEM_DOMAINS = ['binary_sensor', 'sensor', 'lock', 'siren']; // what the Sensors catalog category links to (src/features/devices/domain/sensors.utils.ts)
const ENERGY_ITEM_DOMAINS = [...TOGGLEABLE, 'sensor', 'binary_sensor']; // chargers and batteries report as a sensor ("charging", a percentage) as often as a switch
const ANIMAL_DOMAINS = [...TOGGLEABLE, 'sensor', 'binary_sensor', 'device_tracker', 'person']; // a pet tracker (home / away), a feeder or door sensor, a coop lamp or automatic door
const PLUG_CATEGORIES = [
  'Appliances',
  'Kitchen & dining',
  'Climate',
  'Office',
  'Lighting & devices',
]; // pieces that may be a basic appliance on a smart plug
export function ItemLink({ id }: { id: string }) {
  const plan = useStore((s) => s.plan);
  const patch = useStore((s) => s.patch);
  const tiny = useVp().vp !== 'regular';
  const areas = useAreas((s) => s.areas);
  const states = useStore((s) => s.states);
  const it = plan.items.find((i) => i.id === id);
  const room = it && roomAt(planOfLevel(plan, levelIdOf(plan, it)), it.x, it.y);
  const prefer = useMemo(() => (room ? roomAreaIds(plan, room, areas) : []), [plan, room, areas]);
  if (!it) return null;
  const def = CATALOG[it.kind];
  const wash = washdataOf(states, it.entity); // linked to a WashData appliance: its own line, icon and no plug invitation
  return (
    <HudPanel
      title="Link"
      meta={room?.name}
      onClose={closeInspector}
      className="inspector link-sheet"
    >
      <h3 className="hud-name">{def?.label ?? it.kind}</h3>
      {!(def && isWindowCurtain(it.kind, def.cat)) && (
        <EntityPicker
          label={def?.cat === 'Sensors' ? 'Sensor' : 'Home Assistant entity'}
          value={it.entity}
          onChange={(entity) => patch('item', it.id, { entity })}
          domains={
            deskDomains(it.kind) ??
            utilityDomains(it.kind) ??
            securityDomains(it.kind) ??
            (def?.cat === 'Sensors'
              ? SENSOR_ITEM_DOMAINS
              : def?.cat === 'Energy' || def?.cat === 'Garage & EV'
                ? ENERGY_ITEM_DOMAINS
                : def?.cat === 'Animals'
                  ? ANIMAL_DOMAINS
                  : ITEM_DOMAINS)
          }
          fit={deskDomains(it.kind) ?? utilityDomains(it.kind) ?? domainsForCategory(def?.cat)}
          preferAreas={prefer}
          pressure={it.kind === 'sn_barometer'}
          wash={
            def && offersWashdata(it.kind, def.label, def.cat)
              ? { family: familyOf(`${it.kind} ${def.label}`) }
              : undefined
          }
        />
      )}
      {wash && <WashLine item={it} />}
      {def?.cat === 'Animals' && (
        <small className="field-note">
          A pet tracker shows the animal as a ghost marked away when it is not home. A feeder, door
          or motion sensor shows its reading. A switch or light turns the coop or kennel lamp on.
        </small>
      )}
      {isVacuumKind(it.kind) && <VacuumPosition item={it} />}
      {def && isWindowCurtain(it.kind, def.cat) && <CurtainOptions item={it} prefer={prefer} />}
      {it.entity && (
        <IconPicker
          item={it}
          fallback={wash ? WASH_ICON[wash.kind] : domainIcon(domainOf(it.entity))}
        />
      )}
      {it.entity && <MakeItButton entity={it.entity} />}
      <More tiny={tiny}>
        {def &&
          PLUG_CATEGORIES.includes(def.cat) &&
          !it.entity?.startsWith('light.') &&
          !(wash && !it.params?.plugEntity && !it.params?.powerEntity) && (
            <PlugLink item={it} roomName={room?.name} />
          )}
        <RoomItems type="item" id={it.id} />
        <button
          className="btn"
          disabled={!it.entity && !it.params?.blackoutEntity}
          onClick={() =>
            patch('item', it.id, {
              entity: undefined,
              ...(it.params?.blackoutEntity
                ? {
                    params: Object.fromEntries(
                      Object.entries(it.params).filter(([k]) => k !== 'blackoutEntity'),
                    ),
                  }
                : {}),
            })
          }
        >
          <LinkBreakIcon size={14} /> Clear link
          {def && isWindowCurtain(it.kind, def.cat) ? 's' : ''}
        </button>
      </More>
    </HudPanel>
  );
}
