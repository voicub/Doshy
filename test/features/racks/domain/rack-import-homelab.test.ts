// The owner's rack: thor (a Dell mini PC) holds Docker, Zoraxy, njord and Home Assistant; odin (not in the rack) holds the TrueNAS machine Nasty, a Windows machine, the backup
// server, huginn and paperclip; Nasty holds the apps and services. The wizard must put each of them under the machine that runs it, from the registry, and never offer a Proxmox button.
import { describe, expect, it } from 'vitest';
import { scanImport } from '@/features/racks/domain/rack-import.utils';
import type { ImportCandidate } from '@/features/racks/domain/rack-import.utils';
import { defaultPicks } from '@/features/racks/domain/rack-import-view.utils';
import {
  APPS,
  HOMELAB_REGISTRY,
  HOMELAB_STATES,
  NAS_SERVICES,
} from './rack-import-homelab.fixture';

const scan = scanImport(HOMELAB_STATES, HOMELAB_REGISTRY);
const by = (name: string): ImportCandidate | undefined =>
  scan.candidates.find((c) => c.name === name);
const labels = (c: ImportCandidate | undefined): string[] =>
  (c?.services ?? []).map((s) => s.label);

describe('the owner home: services by the machine that runs them', () => {
  it('thor runs Docker, Zoraxy, njord and Home Assistant, in that order of kind then name', () => {
    expect(labels(by('Thor'))).toEqual([
      'ha.thor.housey.ro',
      'docker',
      'njord.housey.ro',
      'zoraxy',
    ]);
    expect(by('Thor')?.services?.map((s) => s.kind)).toEqual([
      'vm',
      'container',
      'container',
      'container',
    ]);
  });

  it('odin runs Nasty, windows-11, PBS, huginn and paperclip, and is offered as not placed', () => {
    const odin = by('odin');
    expect(labels(odin)).toEqual(['Nasty', 'PBS', 'windows-11', 'huginn', 'paperclip']);
    expect(odin?.elsewhere).toBe(true);
    expect(defaultPicks(scan.candidates)[odin?.key ?? ''].on).toBe(false);
  });

  it('thor has hardware in Home Assistant (the Dell), so it starts ticked', () => {
    const thor = by('Thor');
    expect(thor?.elsewhere).toBeUndefined();
    expect(defaultPicks(scan.candidates)[thor?.key ?? ''].on).toBe(true);
  });

  it('Nasty is ONE TrueNAS machine (not five NAS boxes) with every app and service, unticked', () => {
    const nasty = by('Nasty');
    expect(nasty).toMatchObject({ kind: 'rg_nas_2u_8bay', virtual: true, elsewhere: true });
    expect(nasty?.primary).toBe('binary_sensor.nasty_status');
    expect(labels(nasty)).toHaveLength(APPS.length + NAS_SERVICES.length);
    expect(labels(nasty)).toContain('Plex');
    expect(labels(nasty)).toContain('onlyoffice-document-server'.replace(/^./, 'O'));
    expect(nasty?.services?.filter((s) => s.kind === 'app')).toHaveLength(APPS.length);
    expect(nasty?.services?.filter((s) => s.kind === 'service').map((s) => s.label)).toEqual([
      'FTP',
      'iSCSI',
      'NFS',
      'NVMe over fabrics',
      'SMB',
      'SNMP',
      'SSH',
      'UPS',
    ]);
    expect(nasty?.services?.find((s) => s.label === 'Plex')?.entity).toBe(
      'binary_sensor.truenas_apps_plex',
    );
    expect(
      scan.candidates.filter((c) => /^(Apps|Datasets|Disks|Services|System)$/.test(c.name)),
    ).toEqual([]);
  });

  it('a guest carries its status entity and its CPU, memory and uptime readings, never a button', () => {
    const docker = by('Thor')?.services?.find((s) => s.label === 'docker');
    expect(docker?.entity).toBe('binary_sensor.docker_status');
    expect(docker?.entities).toEqual([
      'sensor.docker_cpu_usage',
      'sensor.docker_memory_usage_percentage',
      'sensor.docker_disk_usage',
      'sensor.docker_uptime',
    ]);
    const every = scan.candidates.flatMap((c) => c.services ?? []);
    const ids = every.flatMap((s) => [s.entity, ...(s.entities ?? [])]);
    expect(ids.filter((id) => id?.startsWith('button.'))).toEqual([]);
    expect(ids.filter((id) => id?.endsWith('_2'))).toEqual([]);
  });

  it('storages (listed under another node by each copy) and the nameless UniFi clients are not offered', () => {
    expect(scan.loose).toEqual([]);
    const every = scan.candidates.flatMap((c) => c.services ?? []);
    expect(every.filter((s) => s.kind === 'storage')).toEqual([]);
    expect(scan.candidates.some((c) => /^[0-9a-f]{32}$/.test(c.name))).toBe(false);
    expect(scan.candidates.some((c) => /^Storage/.test(c.name))).toBe(false);
  });

  it('the rack equipment is still the five things of the photo', () => {
    const ticked = scan.candidates.filter((c) => defaultPicks(scan.candidates)[c.key].on);
    expect(ticked.map((c) => c.name).sort()).toEqual(
      ['Dream Machine Pro', 'Smart-UPS 1500', 'Thor', 'USW-24-PoE', 'Zigbee coordinator'].sort(),
    );
  });
});
