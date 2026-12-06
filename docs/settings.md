# Settings

One list for every setting that belongs to this device or this home, instead of a panel per setting. Part of phase 7 of [ux-redesign-plan.md](ux-redesign-plan.md); the loading, empty and error states of every panel are in [ux-states-audit.md](ux-states-audit.md).

## Where it is

- **Tools > Manage > Settings** (two taps from anywhere), or `Cmd K` and type "settings", "theme", "screensaver", "text size", "backup" and so on: the Tools search and the palette find it by what is inside it.
- **Tools > Manage > Graphics** and **Data and backups** are shortcuts: they open Settings on that section (the quality choice and the backup stay two taps away). The old Display tile became the Appearance section.
- The first-run checklist opens it on Appearance; the palette's footer hint ("Running on a small screen?") opens the Wall display and Pi section; the Graphics notice ("set to ... to keep things smooth") opens Graphics.
- From code: `openSettings(section?)` in `src/core/lib/settings-ui.utils.ts` (a window event named `housey:settings` with `detail: { section }`, so anything can ask). `SettingsHost` (`src/app/_shell/settings-host.tsx`) is mounted once in the dashboard and loads the panel on first use.

## What is in it

| Section | What is inside | Code |
|---|---|---|
| Appearance | theme tiles with previews, status colours (red-green and blue-yellow safe), accent colour, layout (Auto, Compact, Full) | `settings-basics.tsx`, `src/core/components/ui/theme-picker.tsx` |
| Accessibility | text and button size (Small to Extra large), camera turns to face the room, a one-tap High contrast, where the other helps are (colour-blind colours, Eco for less movement) | `settings-basics.tsx` |
| Graphics | Automatic or Eco to Ultra with what each costs, the chip Doshy found, god rays, smoke and flames, lighting from a real sky | `graphics-settings.tsx` |
| Wall display and Pi | a "Right now" list (quality, kiosk mode, keep screen on, screensaver or wall display, each with one sentence on why it matters on a Pi), then keep screen on, full screen, the wall display slideshow, the screensaver, the offline copy | `settings-screen.tsx`, `settings-summary.utils.ts` |
| Notifications | how an alert shows (focus, banner, off), doors and windows left open, the beep | `src/features/alerts/presentation/alert-settings.tsx` |
| Home Assistant | whether Doshy can reach it now (with Try again), Manage homes (address and access token), device icons, people in the home, Assist | `settings-connection.tsx` |
| Units | air pressure unit, barometer source and altitude | `src/features/appliances/presentation/pressure-settings.tsx` |
| Data and backups | versions of the plan, files, backup and import, other homes | `data-settings.tsx`, `use-data-panel.ts`, `data-sections.tsx` |

There is no language setting: the interface is English only, so there is nothing to put under Language.

Every control applies at once and is saved on this device (the same stores as before: `display.store`, `theme.store`, `quality.store`, and so on; no persisted key was renamed). Every control has one or two sentences of plain help under it. **Reset display settings** at the foot puts layout, text size, screen and unit choices back to normal; it keeps the theme, the plans and the data.

## How it looks and behaves

- A modal dialog (`role=dialog`, `aria-modal`, named "Settings"): Tab stays inside (`useFocusTrap`), Esc, the close button and a tap outside close it, focus goes back to what opened it. The Esc stack of the dashboard leaves Esc to it (`aria-modal` is what the stack looks for).
- **Two panes** from 640 px wide (the section list at the left, the section at the right: desktop, 1024x600, 800x480). **One pane** below that (a phone upright): the list first, a tap opens the section with a Back button, so a phone never shows a long scroll of everything.
- Rows are 44 px on touch (`--hit`), text 11 px and up, tokens only, six themes and High contrast, no animation on Eco or under reduced motion (the rise uses `--dur-2`, zero there).
- The code loads on first use (the panel is lazy: the kiosk that never opens Settings never downloads it); a named Skeleton shows meanwhile. The Data and backups body shows a Skeleton while the first answer is on its way and an error state with Try again when the server cannot be reached.
- Hidden while the wall display slides are up, like every dialog (`wall-display.css`).

## Add a setting

Put the control in the section it belongs to (a component of that feature, drawn with `SettingsBlock` or the `disp-sec` / `disp-h` classes), keep the sentence of help under it, and add the words people would search for to `SETTINGS_KEYWORDS`. A new section is one entry in `SETTINGS_SECTIONS`, `SECTION_LABEL` and `SECTION_HINT` (`settings-ui.utils.ts`), one icon in `settings-panel.tsx` and one case in its body.
