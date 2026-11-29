# Command palette and command box

Ctrl/Cmd+K opens the palette: rooms, linked devices, plans, scenes and every action of the app in one searchable list. **Ask Doshy...** narrows it to the command box, where a sentence in plain words ("turn off the lights in the bedroom") is parsed locally, shown as "I understood ..." and only run after Confirm. **Open device card...** and **Switch plan...** narrow the list to device cards or plans. Enter runs a row, Shift+Enter opens the device card of an entity row, Esc closes, Up, Down, Home and End move.

## Where things live (`src/features/commands`)

- `domain/command.model.ts`: `Cmd` (one row), `PaletteMode` (`all`, `cards`, `plans`, `ask`), `PaletteHandlers` (the panels the shell opens), `PaletteContext` (the home as it stands, what a provider sees).
- `domain/command-provider.service.interface.ts`: `ICommandProvider`, the contract a feature implements to add rows: `blocks(ctx)` returns `{ slot, rows }` blocks, `modes` says which palette modes it serves (default `all`), `watch(notify)` is for rows that read data the provider loads itself (the mobile dashboards).
- `domain/command-slots.constants.ts`: `COMMAND_SLOT`, the place of every block. Equal scores rank by this order, so a new block takes a new number in the right place.
- `domain/command-rank.utils.ts`: `score`, `rankCommands` (every query word must be a substring, otherwise a weaker in-order character match shows only when nothing matches as a substring) and `buildCommandRows`.
- `domain/command-parse.utils.ts`, `command-answer.utils.ts`, `command-rooms.utils.ts`, `command-words.utils.ts`: the pure parser of the command box (rooms, devices, scenes, questions).
- `application/use-commands.ts` (the palette's list, rebuilt when the plan, states, view, sky or plans change), `use-ask.ts`, `use-command-context.ts`, `app-commands.utils.ts` (rows that belong to no other feature: Ask Doshy, panels the shell opens, graphics quality, Open device card, shortcuts) and `theme-commands.utils.ts`.
- `presentation/command-palette.tsx`, `ask-result.tsx`, `command-mic.tsx` (the microphone through `IVoiceService` of the assist feature); the palette styles are `src/core/components/ui/palette.css` because the shortcuts overlay shares them.

## Adding rows from a feature

1. In `src/features/<feature>/application/<feature>-commands.utils.ts` export a pure `xCommands(...)` that builds the `Cmd[]` and `export const xCommandProvider: ICommandProvider = { blocks: (ctx) => [{ slot: COMMAND_SLOT.x, rows: xCommands(...) }] }`. A row runs through the feature's own store (never another feature's).
2. Add a slot to `COMMAND_SLOT` and one line to `src/app/_shell/command-providers.registry.ts`. The shell is where features meet: the palette never imports a feature, and a feature never imports the palette.
3. Test the rows (ids, order, meta, what `run` calls) like `test/features/arrival/application/arrival-commands.utils.test.ts`; `test/app/_shell/command-providers.registry.test.ts` pins the order of the whole list.

The Assist hand-off under the command box's answer is a slot too: the shell passes `AskAssist` (`src/app/_shell/ask-assist.tsx`) to the palette, because the commands feature does not know the assist feature.

## Tests

`test/features/commands/` (parser, ranking, the app and theme rows), the per feature `*-commands.utils.test.ts` files and the shell registry test. There is no hook test: the hooks are thin and the ranking and building are pure functions.
