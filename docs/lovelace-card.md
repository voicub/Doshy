# Doshy card for Home Assistant dashboards

`doshy-card` shows your Doshy 3D home as a card on any Home Assistant dashboard: the whole house or one room, without menus. It is a custom card that ships with the Doshy integration (HACS), so there is nothing extra to download or register.

It is a frame around Doshy's own page, opened with `?embed=1` (see [Embed mode](#embed-mode-embed1)). Doshy itself has to be running and reachable from the browser that shows the dashboard: when Doshy is the Home Assistant add-on the card reaches it through Home Assistant itself (ingress), automatically, so it works over https and Nabu Casa with no open port and no setting (see [With the add-on](#with-the-add-on-ingress)); otherwise it uses the address the integration was set up with.

## Add the card

1. Install the Doshy integration with HACS and set it up (steps B in [home-assistant.md](home-assistant.md)). **Restart Home Assistant after installing or updating**, then reload the browser page (a hard reload, or clear the app cache in the companion app).
2. Open a dashboard, **Edit dashboard > Add card**, search for **Doshy**. The visual editor has every option below.
3. Or in YAML (**Add card > Manual**):

```yaml
type: custom:doshy-card
```

That already works: it shows the plan your Doshy calls the home plan, through Home Assistant when Doshy is the add-on, else at the address you gave the integration.

A mobile dashboard on a Lovelace view:

```yaml
type: custom:doshy-card
dashboard: mobile:3
height: 640
```

A fuller example:

```yaml
type: custom:doshy-card
title: Kitchen
view: room:Kitchen
plan: 2
height: 360
interactive: true
```

If the card does not appear in the picker, the integration is not loaded (Settings > Devices & services) or the page was not reloaded after a restart.

## Options

| Option | Default | What it does |
|---|---|---|
| `url` | with the add-on: Home Assistant's ingress path for it; else the address the integration was set up with | Address of Doshy, `http://` or `https://`, no user name or password in it. It overrides everything, ingress included. Set it when the integration is not installed or the dashboard should use another address (for example an `https://` one, see below). The ingress path `/api/hassio_ingress/<token>` is also accepted, relative to the page. |
| `dashboard` | `3d` | What to show: `3d` (the 3D home, everything below) or `mobile:<id>` (one of your [mobile dashboards](mobile.md), `mobile:3` for the dashboard with number 3). The editor lists the mobile dashboards by name (Home Assistant asks Doshy for them). For a mobile dashboard, `plan` and `view` are ignored, `interactive` defaults to **true** (it is made for taps; `false` makes it view-only), `kiosk: false` keeps its own header, and the default `height` is 560 pixels. |
| `plan` | the home plan | Which plan to show: the number in the plan's link (**Copy a link that opens this plan** in Doshy ends in `?plan=2`). Letters, digits, `-` and `_` only. See [plans.md](plans.md). |
| `view` | `3d` | `3d` or `overview`: the whole plan. `room:<name>`: only that room, found by name, upper or lower case does not matter (`room:Living Room`). A name that matches no room shows the whole plan. `rack`: the first rack of the plan; `rack:<name>`: the rack with that name (the one the Rack panel shows, upper or lower case does not matter; a second rack of the same name is `Name (2)`), an unknown name shows the first rack. A rack view opens the rack as **Open rack** does in Doshy: the door open, the camera on the front of the rack (zoomed in to fill the card), the walls and furniture in its way lowered, its equipment with their status LEDs and the strip light, no room chrome. With `interactive: true` a tap on the rack selects a device (an outline in 3D) and a tap on the bulb ring on the rack switches its light; Doshy's device cards (the long press of the app) are not part of embed mode. The name is up to 80 characters, no control characters. |
| `height` | `16/9` | Pixels (`400`, between 100 and 3000) or a width-to-height ratio (`16/9`, `4/3`). A ratio follows the card's width. |
| `kiosk` | `true` | `true`: only the 3D scene (embed mode). `false`: the whole Doshy app in the frame, with its menus. |
| `interactive` | `false` | `false`: view-only. Taps do nothing and touching the card scrolls the dashboard as usual. `true`: taps switch devices as in Doshy, and you can turn and zoom the house; on a touch screen the page no longer scrolls while your finger is on the card. |
| `theme` | `auto` | `auto` follows Home Assistant's dark or light theme and is checked again whenever it changes (the frame reloads then); `dark` or `light` forces one. Doshy's 3D scene is dark either way, so this changes nothing visible yet. |
| `title` | none | A heading above the scene. |
| `lazy` | `false` | `false`: the frame loads at once. `true`: the card first shows its name and a **Show 3D** button, and asks for nothing and loads nothing until it is tapped. `phone`: that button only on a narrow screen (under 600 pixels wide), the frame at once on a tablet or a desktop. A 3D scene is heavy, and an interactive one keeps the page from scrolling under your finger, so a phone should not load one that nobody asked for. Written in YAML (the visual editor keeps it but does not show it). The [room dashboard](lovelace-dashboard.md) sets `phone` on every 3D card. |
| `panel` | `false` | Rack views only (`view: rack`): `true` lays the rack's **front view** (every device with its name, status LED and readings, free rows dashed, read only) over the left of the 3D rack. Shown when the card is 600 pixels wide or more; on a narrower card the 3D view has the whole width. In the visual editor the switch appears when the view is a rack. |
| `exploded` | `false` | `true`: the house is lifted apart in the card (the exploded view of Doshy: storeys apart, or floor, furniture, walls and ceiling apart on a one storey home). A number from 0 to 1 sets how far (`0.8`). Does not apply to a mobile dashboard. The visual editor has a switch for `true`; an amount is written in YAML. |

A wrong value (a plan with spaces, a view that is not `3d`, `overview`, `room:...`, `rack` or `rack:...`, a `panel` or `exploded` that is not true or false (an amount from 0 to 1 for `exploded`)) shows a message in the card that says which setting to fix.

## What the card shows while it works

- A grey shimmer until Doshy has loaded.
- Once Doshy's page has loaded, the frame shows its own wait ("Waiting for Doshy...") until the imported 3D models of the view are loaded and drawn, at most 8 seconds (5 when this browser already keeps them), so the card appears with real models and not grey stand-ins popping in. This is the page's own wait, not the card's: the shimmer above is unchanged and ends as before.
- After 15 seconds without an answer: **Doshy did not answer at <address>**. Check that Doshy runs and that the device showing the dashboard can reach that address (a phone may not resolve `homeassistant.local`, use the IP address). Through ingress it says **Doshy did not answer through Home Assistant** and to check the add-on.
- Through ingress, when Home Assistant answers the frame with an error page: **Doshy is not running** (502 or 503, start the add-on), **Home Assistant did not accept this browser's session for Doshy** (401, reload the dashboard) or **Doshy is for administrators only in Home Assistant** (403).
- **Looking for Doshy through Home Assistant** while the card waits for something that may pass (Home Assistant or the add-on is starting, the Supervisor is slow): it names the reason and asks again (7 questions in about 95 seconds, and again when Home Assistant reconnects). After that it stays on the explanation with a copyable line (`doshy: ingress=missing reason=... session=... page=https card=...`) and a **Try again** button. The reasons and what to do are in [home-assistant.md](home-assistant.md), "When it does not work".
- A refused ingress session says **Home Assistant did not give this browser a session for Doshy** with the code Home Assistant answered. An https dashboard does not fall back to an http address (it could not show it).
- A card file in the browser older than the integration says so (`card file X but the integration is Y`) and tells you to reload without the cache.
- **Mixed content** (see below) is explained in the card instead of showing a blank frame.

## With the add-on (ingress)

When Doshy runs as the Home Assistant add-on, the integration learns the add-on's ingress path from Doshy (`/api/index`) and the card shows Doshy at `https://<your Home Assistant>/api/hassio_ingress/<token>/...`: the same origin as the dashboard, so no mixed content, no open port, no proxy. Nothing to set: update the add-on (0.4.2 or newer: 0.4.1 could not read the Supervisor's answer and never told the integration) and the integration (HACS, then restart Home Assistant), reload the dashboard. The card asks the integration where Doshy is on every load and does not remember a first answer: if the integration does not know the path yet it asks Doshy at that moment, and the card asks again with growing pauses until it has it. Before the frame loads the card makes sure the browser has the **ingress session** cookie that Home Assistant requires for ingress pages (Home Assistant only creates it for its own add-on panels), keeps it fresh while the dashboard is open, and falls back to the address you gave the integration only when the page can show that address. Details: [home-assistant.md](home-assistant.md), "The ingress session". The switch **Open Doshy through Home Assistant when it runs as an add-on** (Configure > The main Doshy entry, default on) turns it off, and `url:` in the card overrides it.

## https and http

This section is for a Doshy that is not the add-on (Docker on another machine, Container and Core installs), or when the ingress switch is off. A browser refuses to show an `http` page inside an `https` page. If you open Home Assistant over `https` (Nabu Casa, a reverse proxy) and Doshy is at `http://...:3000`, the card cannot show it and says so. Either:

- serve Doshy over `https` too (a reverse proxy in front of port 3000) and give the card that address in `url` (or change the integration's address with **Reconfigure**), or
- open the dashboard over `http`.

An `http` address on this very computer (`localhost`, `127.0.0.1`) is allowed by browsers and is not flagged.

Also, if a proxy in front of Doshy sends `X-Frame-Options: DENY` or a `frame-ancestors` policy, the frame stays empty: allow your Home Assistant address there.

## Embed mode (`?embed=1`)

Any page that can show a web page (an `iframe`, Home Assistant's Webpage card, a wall tablet) can use Doshy's embed mode by adding parameters to Doshy's address. Example: `http://doshy.local:3000/?embed=1&view=room:Kitchen&plan=2`.

| Parameter | Meaning |
|---|---|
| `embed=1` | Required, spelled exactly like this. Shows only the 3D scene: no panels, mode bar, brand, toasts, alert banner or keyboard help. Being inside a frame is not enough. |
| `plan=<id>` | The plan to show. Without it, the home plan (not the plan this browser last used). |
| `view=overview`, `view=room:<name>`, `view=rack` or `view=rack:<name>` | The whole plan (default), one room, or one rack (the first rack of the plan, or the one with that name), matched by name without regard to case. A rack view opens that rack (door open, camera on its front) and keeps it open: a tap beside it does not close it. |
| `interactive=1` | Taps switch devices. Without it the 3D view takes no pointer or touch input at all, so the page behind it keeps scrolling. |
| `panel=1` | Rack views only: the rack's front view (names, status LEDs, readings; read only) over the left of the 3D view, on a frame 600 pixels wide or more. |
| `exploded=1` or `exploded=<0 to 1>` | The house starts lifted apart ([the exploded view](plan-editor.md#exploded-view)): `1` is the usual amount, a number is that amount (`0.80`; write `1.00` for the full explosion, a plain `1` means "on"). One storey shows its floor, furniture, walls and ceiling apart; several show the storeys apart. Nothing is saved. A card without `interactive` shows no labels over the layers, one with it lets a tap on a label show that part alone. |
| `theme=dark` or `light` | Accepted and ignored for now. |

What embed mode does and does not do:

- **Read-only.** It never saves anything: no plan or settings are written to the database, no plan picture is uploaded, no 3D models are sent, and no automation (such as the dawn curtain) runs from the frame. It does not change which plan your other devices show. Its own copy of the plan is kept in the frame's session storage, not in the browser storage the normal Doshy page uses. The only thing it can change is a device you switch with `interactive=1`.
- **Light.** It does not download the panels, the catalog or the editor, and works at every graphics quality, including Eco. The graphics quality is the one chosen in that browser.
- **Plan changes** made later in Doshy show after the frame reloads (the card reloads with the dashboard page). Device states keep updating.
- **Models first.** The frame holds its "Waiting for Doshy..." line over the scene until the imported models of the framed view (the room's pieces for `view=room:<name>`, the pieces of the shown storeys otherwise) are loaded, parsed and drawn, at most 8 seconds (`EMBED_MAX_MS`, 5 when this browser keeps them already); a missing model counts as done and keeps its stand-in, and after the wait the remaining models appear as they load. The same gate as the main page uses (docs/performance-load.md, "The splash waits for the models").
- A small frame is treated like a small screen by Doshy's layout rules.
- The screensaver is hidden, but if you set a screensaver in Doshy's Settings in the same browser it can still pause drawing after its idle time. Leave the screensaver off for a browser that shows cards.

## How it works

The integration serves `custom_components/doshy/www/` at `/doshy-card/` through its own route with `Cache-Control: no-cache` (no login is needed for those files, they hold no data; a changed file is read again at once after an update) and adds `doshy-card.js?v=<version>` to every dashboard as a module, the same thing a Lovelace resource does, with no user step. The card asks the integration where Doshy is with the websocket command `doshy/config` (optional `refresh: true`: ask Doshy even for a settled reason, what "Try again" sends), which returns `{ url, ingress, direct, slug, use_ingress, reason, transient, index, doshy_version, integration, problem, detail }`: `url` is what the card puts in its frame (the ingress path when Doshy is the add-on and `ingress` is true, else the address the integration was set up with), `direct` that address in any case (the fallback when the page can show it), `slug` the add-on's id (needed to ask Home Assistant for an ingress session), `reason` why there is no ingress path (or `ok`), `transient` whether asking again soon may help, `problem` the `{ head, text }` the card shows, `detail` the line to copy, `integration` its version. Nothing secret: the same addresses the sidebar panels carry (and no token in `problem` or `detail`). The editor's mobile-dashboard picker uses a second command, `doshy/index` (administrators only): the integration asks Doshy's `/api/index` and returns only `{ mobile: [{ value: "mobile:<id>", label: <name> }] }`, because the browser may not be allowed to ask Doshy itself. Without the integration, or when Doshy does not answer, the picker offers the 3D home and lets you type `mobile:<id>`. The address-building rules live in `www/doshy-card-url.js`, how the answer is read and how long the card keeps asking in `www/doshy-address.js`; the editor is `www/doshy-card-editor.js` and loads only when you edit the card.

Reloading the integration (changing its options) re-adds the module and does not register the file route twice; Home Assistant cannot unregister a route, so the files stay served until the next restart even if you remove the integration.

## What is verified

- The address rules (address checks, `dashboard` choice, plan, view, height, theme, mixed content) and the embed address parsing have unit tests (`npm test`).
- The Python files compile (`python3 -m py_compile custom_components/doshy/*.py`).
- Registration follows the current Home Assistant source (`async_register_static_paths`, `add_extra_js_url`, a websocket command).
- Through ingress the card was run in headless Chrome over https against the ingress simulator (`scripts/ingress-simulator.mjs --sessions`, see [home-assistant.md](home-assistant.md)): 3D home, room view and `dashboard: mobile:<id>` rendered, the session cookie was made first, a refusing Home Assistant fell back to the direct address with the mixed content message, a stopped add-on showed "Doshy is not running". The address rules for the ingress path, the error page texts and the session keeper have unit tests (`scripts/doshy-card.test.mjs`, `scripts/doshy-ingress-session.test.mjs`).
- 0.4.2: the card was also run against the real integration code (on stand-ins of the Home Assistant modules) and a production build of Doshy with a fake Supervisor in the real answer shape: a late ingress answer was picked up (the waiting note, then the card), an exhausted wait ended in the explanation and a working **Try again**, a Doshy that is not an add-on and a refused session were explained, and an old integration's answer ended in the old mixed content message. Details and what is not verified: [home-assistant.md](home-assistant.md), "What is verified". The answer parsing, the asking loop and its limits have unit tests (`scripts/doshy-address.test.mjs`).
- The rack view (`view: rack`, `rack:<name>`, `panel`) was driven in headless Chrome against a dev server of Doshy with a copy of the owner's plan, on a fake Home Assistant answer: at 1366x768 and 390x844, view-only and interactive, Eco and Balanced. The door opened, the camera framed the front of the 6U wall rack, the LEDs and the strip light showed, a tap on the bulb ring sent the toggle of the rack light, a tap selected a device, the front view showed names and readings at 600 px and more and was gone on a phone, and `view=room:<name>` and `view=3d` were unchanged. Software drawing is dark and slow: colours and speed were not judged. The address rules and options have unit tests (`scripts/doshy-card.test.mjs`, `test/core/utils/embed.utils.test.ts`).

Not verified: the card has not been run in a real Home Assistant (nor through a real Supervisor's ingress, Nabu Casa or a phone), and embed mode has not been driven in a browser by the author of this page. The editor's form (including the mobile-dashboard picker and the `doshy/index` command), the picker entry, the card's behaviour in the masonry and sections layouts, the mixed-content message and the 15-second message are written from the frontend's documented behaviour. If something is off, please report it with your Home Assistant version and dashboard layout.
