# Tools: the mode bar, the Tools sheet and the tool registry

Every action that opens a panel, starts a drawing tool or runs a command is a **tool**. One list of tools feeds three surfaces: the **mode bar** (the pinned tools), the **Tools sheet** (all of them, grouped) and the **command palette** (one row each). Design background: [ux-redesign-plan.md](ux-redesign-plan.md) phase 2; the tokens and components: [design-system.md](design-system.md).

## What the user sees

**Mode bar** (`src/app/_shell/mode-bar.tsx`, `mode-bar.css`), on every layout. Four labelled modes (Live, Plan, Furniture, Link; the saved value of Link is still `ha`; Alt+1 to Alt+4), then undo and redo (regular layout, Plan and Furniture only), then the pinned tools, then **Tools**, then (regular layout only) the Cmd K hint. On the regular layout it is a capsule floating above the scene, centred. On tiny and small layouts it is the full-width bottom bar: icon over label on a phone and a 7 inch panel, side by side at 1024x600.

Pins in the bar: up to 6 on the desktop, 5 at 1024x600, 4 on a 7 inch landscape panel, none on a phone (there the pins are the first row, "Pinned", of the Tools sheet). The default Live bar on a desktop is 4 modes, 4 pins (Scenes, Climate, Energy, Statistics), Tools and Cmd K: 10 controls.

**Tools sheet** (`src/app/_shell/tools-sheet.tsx`, loaded lazily, with `tools-grid.tsx`, `tool-tile.tsx`, `tools-sheet.css`). A popover above the bar on the regular layout, a bottom sheet (portrait) or side sheet (landscape) on compact layouts. From the top:

- A search box: the same words the command palette finds. Enter opens the first match. It searches every mode; running a tool of another mode switches to that mode first. Down enters the grid.
- An **Edit pins** chip. In pin mode a tap pins or unpins a tile; a right click or a long press pins anywhere.
- A **Pinned** section (n of 6).
- Groups of labelled tiles: **Edit** (regular layout only: the drawing tools and plan actions of Plan mode, the furniture actions of Furniture mode, Map areas and Connect energy of Link mode), **Home** (Climate, Energy, Statistics, Media, Calendar, Notifications, TV when the plan has one), **Control** (Scenes, Entities, Routines, Advisor), **Insight** (Home health, Twin health, Maintenance, Who is where), **Explore** (Layers, Walk, Exploded view, Sunlight, Night sky, Map, and on compact layouts Scene and sky), **Manage** (Plans, Mobile dashboards, Share, Settings, Data and backups, Graphics, Shortcuts, Search and commands; Settings is the one list of [settings.md](settings.md), and Data and backups and Graphics open it on that section). History and Events are no tiles: the **Layers** tile (or the Layers pill of the Live view) opens the sheet with their tabs, and the palette rows History (the Y key) and Events stay (`tile: false` in `ToolDef`, palette only).

The **Optimise my home** tile (Manage, `src/features/models/application/model-fit-tool.registry.ts`) is a tool with a `run` and no panel key: it opens the Fit to budget dialog, which `src/app/_shell/model-fit-host.tsx` shows ([models.md](models.md), "Fit to budget and Optimise my home").

Which tiles show depends on the mode (Climate is Live only). The kiosk hides the developer rows (Entities, Shortcuts, Search and commands). Arrow keys, Home and End move between tiles. Esc, the close button, a tap outside and a swipe close the sheet (the shared panel stack, panel key `tools`).

**Scene and sky** (compact layouts, Live) is a second view inside the sheet with the layer, level, surroundings, cut-away, tidy labels, History, Events, cinema, sky, weather and season controls.

The editing tools of Plan, Furniture and Link mode are also the **tool rail** (`src/app/_shell/tool-rail.tsx`, groups in `src/features/plan-editor/application/rail-groups.utils.ts`, described in [plan-editor.md](plan-editor.md)): a column at the left (a strip above the mode bar on a portrait phone) with one button per group and a flyout for groups of several tools; the Plan menu holds building, surroundings, sunlight, trace, sync and the file actions. Undo and redo are in the bar on the regular layout and in the rail on compact ones. The Edit group of the sheet (regular layout) still lists the same tools, with their keys. Settings (appearance, accessibility, graphics, wall display and Pi, notifications, Home Assistant, units, backups) is Tools > Manage > Settings on every layout.

Hotkeys do not depend on any of this: `src/app/_shell/use-hotkeys.ts`.

## Pins

`src/features/tools/application/tool-pins.store.ts` keeps the pinned ids in `localStorage` under `doshy-tool-pins`, **this browser only**. The value is `null` until the user changes it, which means "the defaults"; the pure rules (defaults, limit per layout, toggle) are in `tool-pins.utils.ts`.

## The registry

- `src/features/tools/application/tool.model.ts`: `ToolDef` with `id`, `label`, `hint`, `icon`, `group` (`edit`, `home`, `control`, `insight`, `explore`, `manage`), `modes`, `kiosk`, `hotkey`, `keywords`, `needs` (`'tv'`, `'compact'` or `'regular'`), `palette`, then either `panel` (a key the shell opens) or `run`, and the hooks `useActive`, `useDisabled`, `useBadge`.
- `tool-registry.store.ts`: `registerTool` and `useToolRegistry`.
- Pure helpers: `tool-select.utils.ts` (which tools show for a mode, layout and kiosk), `tool-pins.utils.ts`, `run-tool.utils.ts` (runs a tool, switching mode first when needed), `tools-commands.utils.ts` (the palette rows). `tool-message.store.ts` holds the one line a tool can say after it ran; the mode bar shows it above itself for a few seconds.
- Each feature registers its tools in its own `<name>-tool.registry.ts` (or `media-tool.tsx`). `src/app/_shell/tools.registry.ts` is the one import list: one line per feature, and the order of the lines is the order of the tiles inside a group.
- The shell owns the panels that are React state in the dashboard: `src/app/_shell/use-tool-shell.ts` maps a tool's `panel` key to opening it (context `tool-shell.context.tsx`). Tools of that kind are in `src/app/_shell/shell-tools.registry.ts`.
- The command palette lists one row `act:<tool id>` for every tool with `palette !== false`, so a tool is added in one place and is found in the sheet, the bar and the palette.

## Add a tool

1. Register it in the feature (a panel the shell already knows, here a `panel` key):

```ts
// src/features/scenes/application/scenes-tool.registry.ts
import { SparkleIcon } from '@phosphor-icons/react';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'scenes',
  label: 'Scenes',
  hint: 'Movie night, good morning, away: many devices at once',
  keywords: 'movie night good morning away bedtime edit make new scene',
  icon: SparkleIcon,
  group: 'control',
  modes: ['live'],
  panel: 'scenes',
});
```

2. Add one import line to `src/app/_shell/tools.registry.ts`.
3. A new `panel` key needs a case in `use-tool-shell.ts`; a tool that only does something uses `run` instead of `panel`.

Labels are plain words (no icon-only tiles), and a tool needs a `hint` and `keywords` so search finds it. Kiosk-hidden rows set `kiosk: false`.

**Do not put a changing context above the 3D canvas.** The R3F canvas bridges every React context above it, so a provider whose value changes on each dashboard render re-commits the whole scene. `ToolHostContext` therefore wraps the HUD (`.chrome`) only.
