# Doshy services card

One native Lovelace card of the Doshy bundle (`custom_components/doshy/www/cards/doshy-cards.js`): `doshy-services`, to see at a glance whether the things you run are up. It shares the card model of every Doshy card (Look, element styles, rules, templates, actions, Eco tier): see `docs/lovelace-cards.md`. This page lists what is specific to it.

It is made for a homelab: the VMs and containers of a Proxmox cluster, the apps and services of a TrueNAS box, Docker containers, storage pools, anything that has a status entity. It reads only the states Home Assistant already gave the card; it asks for no history and calls no service on its own.

### doshy-services

`type: custom:doshy-services`. Services grouped by host. Each row has the service's name, an icon for its kind, a status dot with the status in words, and optional readings (CPU, memory, disk, uptime). A header says how many run (`7 of 8 running`) and, when something is wrong, says what in words.

```yaml
type: custom:doshy-services
name: Services
groups:
  - name: Thor
    icon: mdi:desktop-tower
    items:
      - entity: binary_sensor.docker_status
        name: Docker
        kind: container
        cpu: sensor.docker_cpu_usage
        memory: sensor.docker_memory_usage
        uptime: sensor.docker_uptime
      - entity: binary_sensor.zoraxy_status
        name: Zoraxy
        kind: container
```

| Option | Default | What it does |
|---|---|---|
| `groups` | | The list of groups, usually one per host. A group has a `name`, an optional `icon` (`mdi:...`) and `items`, the services it holds. A group without items is left out. Needs at least one service, else the card says how to add one |
| `layout` | `list` | `list` (one row per service), `grid` (tiles), `compact` (one line of dots per group, with counts) or `table` (columns for CPU, memory, disk and uptime) |
| `show` | all four | Which readings to show: any of `cpu`, `memory`, `disk`, `uptime`. A reading is shown only for a service that has that sensor |
| `show_summary` | `true` | The header line `7 of 8 running` with what needs attention |
| `down_first` | `false` | Stopped and unavailable services come first inside their group |
| `sort` | `config` | The order inside a group: `config` (as you listed them) or `name` (alphabetical). With `down_first` the down ones come first and the order inside each part follows `sort` |
| `columns` | `0` | The number of tile columns of the `grid` layout; 0 is as many as fit (a tile is at least 156 px wide) |

`name` is the card title. The usual keys (`look`, `theme`, `performance`, `height`, `elements`, `rules`, `visibility`, `templating`, `tap_action`, `hold_action`, `double_tap_action`) work as on every Doshy card.

**An item** (one entry of a group's `items`; a bare entity id is accepted and means just `entity`):

| Key | What it does |
|---|---|
| `entity` | Required. The status entity, see below |
| `name` | The name shown. Empty: the entity's friendly name. Templates work |
| `kind` | `vm`, `container`, `app`, `service` or `storage`: picks the icon (a screen, a cube, an app grid, a gear, a disk). Empty: `app` for an `update.*` status entity, else `service` |
| `cpu`, `memory`, `disk` | A sensor with the usage. A percentage gets a bar that turns amber from 75 % and red from 90 %; a sensor in another unit (`GiB`) is shown as a number with its unit |
| `uptime` | A duration sensor (in `s`, `min`, `h` or `d`) or a timestamp sensor (the time it started). Shown as `3d 4h`, `1h 05m`. A timestamp sensor repaints once a minute |
| `update` | An `update.*` entity. While it is on, the row shows an amber `Update available` chip. An update never counts as down |
| `icon` | An `mdi:` icon that replaces the kind icon |
| `tap_action`, `hold_action`, `double_tap_action` | What a tap, a hold and a double tap on the row do. Tap defaults to the details (more info) of the status entity; hold and double tap do nothing unless you set them |

**What the status says.** The status entity is read the way it is most often meant:

| The entity | Running | Stopped | Unavailable |
|---|---|---|---|
| `binary_sensor`, `switch`, `input_boolean` | `on` | `off` | `unavailable`, `unknown`, or no such entity |
| a `binary_sensor` with device class `problem` | `off` (says "OK") | `on` (says "Problem") | as above |
| a `sensor` with text | `running`, `online`, `started`, `up`, `active`, `ok`, `connected`, `healthy` | `stopped`, `offline`, `down`, `exited`, `dead`, `failed`, `error`, `paused`, `suspended`, `inactive`, `disconnected` | any other word (shown as it is, for example "Pre launch") |
| a `sensor` with a number | any number | | |
| an `update` entity | up to date, or "Update available" | | `unavailable` |

The word is always beside the dot, and the shapes differ too (a round dot is running, a square is stopped, a dashed ring is unavailable), so the colours are never the only signal. A service that is down gets a red tinted row, an unavailable one a dashed outline and a dimmed icon.

**The header.** `7 of 8 running` counts the services whose status entity is running. Beside it come the words for what needs attention: `1 stopped` (red), `2 unavailable` (grey), `1 update available` (amber). The dot at its left is round and green when everything runs, a dashed ring when something is unavailable, a red square when something is stopped. Every group repeats the count for itself.

**Readings that report nothing** show `-`, never 0. A service where every reading reports nothing (a stopped VM has no CPU) shows no readings at all.

Layouts:

- `list`: icon, name and status on the left, the readings with their bars at the right; on a card narrower than 430 px the readings go to a second line, across the row.
- `grid`: tiles with the icon and name on top, the status, and the readings as rows with a bar. `columns` fixes the count, but a tile never gets narrower than 104 px: on a narrow card the count is lowered.
- `compact`: a group heading with its count and one dot per service, in wrapping lines. Each dot is a button (44 px on a touch screen) with the service's name and state for a screen reader and a tooltip. Tap opens the details.
- `table`: one table for all groups (group rows in it) with the columns Service, Status and one per reading some service has. It scrolls sideways inside the card when it is wider than the card (a phone); the scroll area can be focused and scrolled with the arrow keys.

Elements: `title` (text, icon, visibility: the card title), `summary` (text, visibility: the `7 of 8 running` line), `group` (text, icon, visibility: a group heading), `row` (box, anim, visibility, actions: a service row, tile, dot or table row), `icon` (icon, anim, visibility: the kind icon), `name`, `status` (text, visibility: the status word), `led` (icon, anim, visibility: the status dot), `reading` (text, visibility: one reading with its label), `bar` (box, visibility: the usage bar), `update` (text, icon, visibility: the update chip), `card`. Rules see the status entity of the row, so a rule can restyle one service:

```yaml
rules:
  - entity: binary_sensor.docker_status
    value: "off"
    element: row
    style: { glow: 70 }
```

A card narrower than 280 px (half a phone screen) switches to a tight form: the readings are one wrapped line of label and value without bars, and a list row drops its kind icon, so a long list stays short. The card asks for at least 6 of the 12 columns in the sections view.

Motion: a bar's width animates over half a second when it changes, only at the full performance tier. Nothing loops; Eco and reduced motion draw everything still.

## Examples

**Proxmox guests of two hosts.** Proxmox VE devices have a status binary sensor and CPU, memory, disk and uptime sensors per guest. The two hosts of a cluster list their guests in two groups:

```yaml
type: custom:doshy-services
name: Homelab
layout: list
down_first: true
groups:
  - name: Thor
    icon: mdi:desktop-tower
    items:
      - { entity: binary_sensor.docker_status, name: Docker, kind: container, cpu: sensor.docker_cpu_usage, memory: sensor.docker_memory_usage, disk: sensor.docker_disk_usage, uptime: sensor.docker_uptime }
      - { entity: binary_sensor.zoraxy_status, name: Zoraxy, kind: container, cpu: sensor.zoraxy_cpu_usage, memory: sensor.zoraxy_memory_usage, uptime: sensor.zoraxy_uptime }
      - { entity: binary_sensor.home_assistant_status, name: Home Assistant, kind: vm, cpu: sensor.home_assistant_cpu_usage, memory: sensor.home_assistant_memory_usage, uptime: sensor.home_assistant_uptime }
  - name: Odin
    icon: mdi:server
    items:
      - { entity: binary_sensor.nasty_status, name: Nasty, kind: vm, cpu: sensor.nasty_cpu_usage, memory: sensor.nasty_memory_usage, uptime: sensor.nasty_uptime }
      - { entity: binary_sensor.pbs_status, name: Backup server, kind: vm }
```

The entity ids differ per install (Proxmox names them after the guest); pick yours in the visual editor's YAML box or from Developer tools > States.

**TrueNAS apps and services.** The TrueNAS integration gives every app a status binary sensor and an update entity, and every system service (SMB, NFS, SSH...) a status binary sensor. Tiles suit them, with the update chip:

```yaml
type: custom:doshy-services
name: Nasty
layout: grid
show_summary: true
groups:
  - name: Apps
    icon: mdi:apps
    items:
      - { entity: binary_sensor.plex_status, name: Plex, kind: app, update: update.plex }
      - { entity: binary_sensor.nextcloud_status, name: Nextcloud, kind: app, update: update.nextcloud }
  - name: Services
    icon: mdi:folder-network
    items:
      - { entity: binary_sensor.smb_status, name: SMB, kind: service }
      - { entity: binary_sensor.nfs_status, name: NFS, kind: service }
      - { entity: binary_sensor.ssh_status, name: SSH, kind: service }
```

**One line per host.** The compact layout is good at the top of a view:

```yaml
type: custom:doshy-services
layout: compact
groups:
  - name: Thor
    items: [binary_sensor.docker_status, binary_sensor.zoraxy_status]
  - name: Odin
    items: [binary_sensor.nasty_status, binary_sensor.pbs_status]
```

**A table of numbers.** CPU and memory side by side, stopped first:

```yaml
type: custom:doshy-services
layout: table
show: [cpu, memory, uptime]
down_first: true
groups:
  - name: Thor
    items:
      - { entity: binary_sensor.docker_status, name: Docker, cpu: sensor.docker_cpu_usage, memory: sensor.docker_memory_usage, uptime: sensor.docker_uptime }
```

**Tap and hold.** A row opens the details of its status entity on tap; give it more:

```yaml
type: custom:doshy-services
groups:
  - name: Thor
    items:
      - entity: binary_sensor.zoraxy_status
        name: Zoraxy
        hold_action: { action: url, url_path: "https://zoraxy.example.com" }
```

Never point a tap at a power or restart button of a hypervisor on a dashboard everyone in the house can reach; the card does not offer one.

## The editor

`groups` is edited as rows: a group's name and icon as fields, its list of services as YAML (the `items` box takes the keys of the item table above). Everything else is a field with a picker. A new card from the picker starts with one group of up to four real binary sensors and switches of your Home Assistant.

## Verified without Home Assistant

The fake Lovelace page has `services-list`, `services-grid`, `services-compact`, `services-table`, `services-states`, `services-many` and `services-styled` scenarios on a made-up homelab (`scripts/lovelace-fake/services-family.js`, all values invented). The phone audit has no high or medium finding for them at 320, 360, 390, 430 and 768 px in dark and light, Atelier and Classic, and at 320, 360 and 390 px as a half width section card and at 2x scale (one low finding: empty space under the shorter of two cards in a row). What only Home Assistant can confirm: the real `ha-icon` glyphs, the real Proxmox and TrueNAS entities (their ids, states and uptime sensors), and the more-info dialog opening.
