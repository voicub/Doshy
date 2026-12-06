# Notices: the one place the screen says something

Phase 4 of [ux-redesign-plan.md](ux-redesign-plan.md). Before, nine pieces drew over the picture on their own: the alert banner, the offline strip and chip, the inbox toast, the update toast, the scene toast, the graphics notice, the plan notices, the save status banners and three chips (Home health, Twin health, Advisor). They stacked, repeated each other and on a phone one alert was 95 px tall. Now there is one **Notices tray**.

## What the person sees

- One row under the top strip (`src/app/_shell/notices-tray.tsx`, in the `hud-top` slot; under the strip on compact layouts). It is a `Notice` ([design-system.md](design-system.md)): a critical one is the full-width banner (`role="alert"`), the rest are rows (`role="status"`). Every row has inline actions or none; the close button appears only when the notice can be closed.
- A **count chip** ("+2") for everything else. It opens a list of rows; Esc, a tap outside or the chip closes it. When only quiet notices wait the chip stands alone ("3 notices").
- Heights: a row is 44 px (text-less) to about 70 px; a critical alert is 51 px at 800x480 (limit 56) and 67 px on a 390 px phone (was 95). On a phone the actions are icon buttons (the label stays as the accessible name).

## Rules (`src/core/utils/notice-queue.utils.ts`, tested)

1. **Priority**: critical, then the answer to what the person just did (`reply`: a scene ran, a toggle failed, Undo), then warnings, then everything else. Inside a rank: source weight, newer first, id.
2. **One expanded row.** The rest are in the chip's list.
3. **Never the same notice twice**: notices with the same `key` are one (the higher ranked wins). The connection has one key for "Home Assistant unreachable" and "Offline: showing the last known state"; the plan sync has one for conflict, offline and not saved. Alerts are no longer also an inbox toast (phase 1).
4. **Quiet notices** (Home health, Twin health, Advisor) never take the row; they wait behind the chip, only exist while there is something to say ("All normal" is not shown), and their close button hides them for this session (the number is in the id, so they return when it changes).
5. **Calm auto-dismiss**: a critical notice never expires. Any other expires only if its source gave a `ttl` (inbox 8 s, graphics 14 s, a failed toggle 10 s), the timer runs only while it is the shown row and no pointer or focus is on the tray. The scene result (12 s) and the plan Undo (10 s) are timed by their own stores.
6. Critical = alarm, leak, smoke, Home Assistant unreachable. Warning = window left open, scene that had trouble, a failed toggle, two versions of the plan, offline plan sync. Info = update, graphics change, plan deleted elsewhere, a plan kept, first run.

## Sources (one hook each; the tray only sees `TrayNotice`, `src/core/components/ui/notice-tray.model.ts`)

| Notice | Hook |
|---|---|
| Alerts (Acknowledge, Snooze, Details; the shut-off step of a leak is the body) | `src/features/alerts/presentation/use-alert-notices.tsx`; `alert-engine.tsx` keeps the driver and the dialog |
| Inbox toast | `use-inbox-notice.ts` (the bell chip stays in the strip) |
| Home Assistant unreachable, offline, stale copy | `src/features/offline/presentation/use-connection-notice.ts` |
| New version | `use-update-notice.ts` |
| Scene result with Restore previous | `src/features/scenes/presentation/use-scene-notice.ts` (the mobile dashboard keeps `SceneToast`) |
| Graphics lowered | `src/core/components/ui/use-graphics-notice.ts` |
| Plan deleted elsewhere, Undo, confirmations, a failed action | `src/features/plans/presentation/use-plan-notices.ts` |
| Two versions, a plan kept, offline, not saved | `use-sync-notices.tsx` (`sync-status.tsx` is now only the "Saving / Saved" status light) |
| Home health, Twin health, Advisor (quiet) | `use-health-notice.ts`, `use-twin-notice.ts`, `use-advisor-notice.ts` |
| A light or switch that did not answer | `src/features/devices/presentation/use-toggle-notice.ts` |
| First run checklist | `src/app/_shell/use-first-run-notice.tsx` |

`src/app/_shell/use-tray-notices.ts` lists them all. To add a source: write a hook that returns a `TrayNotice` and add it to that list.

## First run checklist

A notice with four steps in its body: **Connect Home Assistant** (opens Plans, Homes), **Link your devices** (the entity list), **Link a room** (Map areas, in Link mode), **Pick a theme** (Settings, Appearance). It shows once the first states poll has answered, until the twin has a connection, a linked device and a mapped room, or until the close button is used (remembered on this screen: `doshy-first-run` in localStorage). Rules in `src/app/_shell/first-run.utils.ts` (tested). Before Home Assistant was ever reached the connection notice is left out: the first step says why. On a short screen the steps are two columns.

## Optimistic toggles

`toggle` / `toggleMany` in `src/features/plans/application/plans.store.ts` flip a light, switch, input_boolean, fan, automation, humidifier or remote at once (the marker, the lights count and the room row all read the same state); Home Assistant answers later. A poll that arrives before Home Assistant published the change does not flip it back (`holdFlips`, 2.5 s). On failure the control goes back to what Home Assistant reports and the tray says "Could not reach Home Assistant. Tried 1 light." with Try again; the app no longer turns "offline" for one failed toggle. Covers, media players, climate and vacuums are not flipped early (their result is not on/off). Pure rules: `src/features/devices/domain/optimistic-toggle.utils.ts`; the message: `src/core/services/toggle-feedback.store.ts`.

## Layout contract

The tray writes `--alert-h` and `html[data-alert]` while it takes room (whatever it shows, not only alerts) so the compact room bar and room rail step down (`notices-tray.css`). The walkthrough keeps only the tray inside the HUD slots. The old 24 to 28 px offline strip and the `.app.offline` shift are gone.
