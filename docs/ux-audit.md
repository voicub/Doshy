# UX audit

An audit of the Doshy interface as a UX architect: information architecture, navigation, density, consistency, legibility, touch, keyboard, responsive behaviour and perceived performance. It is measured on real screens, not read from code. The target design that answers it is [ux-redesign-plan.md](ux-redesign-plan.md); the design system proposal is [design-system.md](design-system.md); a clickable prototype of the direction is in [ux-prototypes/index.html](ux-prototypes/index.html) (open it from disk).

No finding blocks a task: everything can be done today. Severity is therefore **high** (frequent friction, or breaks a first-class target such as the Pi kiosk), **medium** (friction on a common task, or inconsistency), **low** (polish). Effort is **S** (under a day), **M** (one to three days), **L** (more than three).

## Method and fixtures

- **Build.** A production build (`next build`, `next start`) of commit `1fce2c0` in a git worktree under `/tmp`, never the owner's dev server. The database is a `VACUUM INTO` copy of the owner's (plan "Home": 117 items, 14 rooms, 6 shown rooms, one level; 2 mobile dashboards). The real database and the real Home Assistant were never touched.
- **Home Assistant.** A small fake HA (REST only) serving 47 states for the entities the plan links, plus sun, two persons and a weather entity. All values are synthetic. The fake has no history, logbook, registry or WebSocket, so History, Events, Statistics and the twin registry show their empty or error states; those are used only to judge how errors are presented, never as findings about the data. Write routes (`/api/ha/service`, toggle, scene, automation, assist) were blocked in the browser.
- **Browser.** A private headless Chrome for Testing 150 (software GL). A second instance with `--blink-settings` set to a coarse primary pointer (so `data-coarse="1"`, as on a touch screen) was used for 390x844 (phone), 800x480 (Pi 7 inch), 1024x600; the first for 1366x768 and 1920x1080. Screenshots were looked at one by one; the curated ones are in `docs/ux-prototypes/shots/` (36 small WebP files, 1.7 MB in total, including the three scene backdrops and three previews of the prototype).
- **Numbers.** Counts come from small DOM probes (appendix), repeated on each viewport after the default Live view had settled and the one open-window alert of the fixture had been acknowledged. Percentages of the screen covered by HUD surfaces come from a rasterised hit test on an 8 px grid. Font, radius, z-index and colour counts come from the CSS sources. Wall times are not used: the machine was loaded.
- **Themes.** Neon (default) everywhere; Daylight and High contrast on Live at 1366x768.

## What already works (keep it)

These are real strengths and the redesign builds on them.

- Every one of the 118 visible controls on desktop Live has an accessible name (0 unnamed, on all five viewports). The icon set is one library (Phosphor, 225 imports).
- Themes are token based, contrast tested per theme, with colour-blind status palettes and a High contrast theme ([themes.md](themes.md)). The palette tokens in `src/app/theme-tokens.css` are good enough to keep unchanged.
- The compact layout already has the right bones: a top strip, a bottom bar with the four modes and More, one panel at a time, sheets that close by Esc, tap outside or swipe ([small-screens.md](small-screens.md)).
- The command palette indexes everything (191 rows on an empty query), including themes and status palettes.
- The offline state is clear and calm (banner, "Offline" chip, last data kept). The z-index ladder (`src/app/layers.css`) and the slot system (`src/core/components/ui/hud-slots.css`) are the correct mechanism for collision-free stacking.
- The phone-first mobile dashboards are visually polished.

## Findings

Screenshots are in `docs/ux-prototypes/shots/`.

### Navigation and information architecture

| ID | Sev | Effort | Finding | Task hurt |
|---|---|---|---|---|
| N1 | High | L | **The dock is a wall of unlabelled icons.** Desktop Live: 27 buttons (4 modes, 16 feature panels in one undifferentiated run, 6 global, the palette). Plan mode: 37. Furniture: 21. Only a hover tooltip names them, so a touch screen on the regular layout and newcomers cannot read the dock. Modes, tools, layers, panels and settings share one bar. | find a feature; teach someone |
| N2 | High | M | **One function, three or four doors.** History: dock icon, "History" in the bottom bar, the time chip. Layers: dock icon, the "Layers" button with a badge, the "Layer" segmented control, the "Show" segmented control. "Layer" (Heat, Humidity, Presence, Power, Pipes) and "Show" (Temp, Humidity, CO2, Light) overlap in meaning (Heat/Temp, Humidity/Humidity) and the Layers menu then says "Analysis (one at a time)" and "Hidden layers". | see a layer; replay; understand what is on |
| N3 | High | M | **No panel discipline on the regular layout.** Esc closes 3 of 17 dock panels (Statistics, Entities, Map; the other 14 stay open, measured after a click on the dock button, which is how a user opens them). Panels stack: Twin health on the left, the room Devices sheet on the right, an alert banner and a toast at once (`desktop-panel-collision.webp`); Scenes with Media with History with Night sky pile up in the same session. "One panel at a time" (`useOnePanel` in `src/app/_shell/use-dashboard-effects.ts`) is enforced only when `compact` is true. | close a panel; keep the house visible |
| N4 | High | M | **The HUD covers a third of the picture.** Share of the viewport under HUD surfaces in the default Live view: 36.5 % at 1366x768, 43.4 % at 800x480, 33.0 % at 1024x600, 29.1 % at 390x844, 19.4 % at 1920x1080. The bottom centre alone stacks five pieces (heat-leak card, Layers/History/Events, Layer, Show, mini player; `desktop-live.webp`), and the top row has 15 cells with jargon ("OPEN 1", "21.4 > 22.0", "Cut-away All"). | look at the house |
| N5 | Medium | S | **Appearance and Display have no door on desktop.** No visible control named Display, Appearance or Theme on desktop Live (probe). Theme, interface size, layout and screensaver are reachable only through the palette (`Theme: Daylight`) or the palette footer link. The compact menu does list "Display". | change the theme; make text bigger |
| N6 | Medium | S | **The phone menu is a 4.6 screen scroll.** The sheet is 2,929 px tall in a 643 px viewport with about 100 controls: 16 equal tiles, then the whole "Scene" section (layers, sliders, sky, season, holidays), then Settings. History replay and Events sit in the middle; Graphics and Data are at the very bottom; there is no search and no group titles over the first 16 tiles (`phone-menu.webp`). | replay yesterday; export a backup; change quality (all need scrolling) |
| N7 | Medium | M | **Edit tools eat the small screen.** On 800x480 the strip (44), the tool strip (57) and the bar (55) take 156 of 480 px (32 %) before content; Furniture with the catalog open leaves 324 px for scene plus list (`pi-catalog.webp`). Plan has 15 tools in a horizontal scroller with no scroll affordance (`pi-plan.webp`). | add a lamp on the Pi; draw a wall |
| N8 | Medium | S | **Entering a room takes two taps on small targets.** On phone and Pi the first tap on a room card only selects it; "Enter", "Devices" and "Walk" then appear as a column of small icons at the screen edge, partly clipped at 390 px (`phone-room.webp`). | go to a room |
| N9 | High | S | **Phone, Live: the Menu button is off screen.** In the 390 px strip the Menu button sits at x=397 (width 44) and the bell is cut at 393 (bounding boxes). "More" in the bottom bar still opens the menu, so it is not blocking, but one of the two entries is dead (`phone-live.webp`). | open the menu |
| N10 | Low | S | **Hidden focus stops.** On phone, 14 device markers sit at x=-16 off screen as focusable 32 px buttons. | keyboard and screen reader on phone |

### Alerts, errors, feedback

| ID | Sev | Effort | Finding | Task hurt |
|---|---|---|---|---|
| A1 | High | S | **An alert is shown twice and is huge.** One open-window alert renders as a yellow banner (three large buttons) and, beside it, a dark toast with the same sentence. At 800x480 together they take about 118 px (25 % of the height) and the banner covers the title and first row of the menu sheet (`pi-live-alert.webp`, `pi-menu.webp`); at 390x844 about 178 px (21 %, `phone-sheet-alerts.webp`). A wall display is where a persistent alert most often stays on screen. | use the Pi while an alert is active |
| A2 | Medium | S | **Raw error text, uneven recovery.** "HOME ASSISTANT UNREACHABLE fetch failed" (`phone-offline.webp`) shows a runtime string; Events says "Could not load the events: Could not reach Home Assistant" with no Retry while History next to it has Retry. | recover from an outage |
| A3 | Medium | M | **No loading skeleton.** The first frames are an almost black page (the frame at about 0.3 s is a flat dark fill), then the whole HUD appears in one step. First contentful paint was 656 ms on a warm cache on a loaded machine (a relative figure, not a network measure). The room rail has a `loading` flag but nothing is drawn for the other regions. | first impression, slow Pi |
| A4 | Medium | M | **First run is dense.** On a clean origin and an empty database the first screen is the starter plan already inside the Office room with the device sheet, the yellow alert, its toast, two health chips and the Layers stack all at once; there is no welcome and no checklist (Link Home Assistant, map areas, sync, add a device). Why the room view opens first was not investigated. | first use |

### Legibility, touch, keyboard, accessibility

| ID | Sev | Effort | Finding | Task hurt |
|---|---|---|---|---|
| L1 | High | M | **Text is too small to read at a distance.** Text elements under 11 px: 96 of 148 on 1366x768 Live, 104 of 157 at 1920x1080 (the HUD does not grow with the screen), 27 of 63 on 1024x600 (the 9.5 and 10.5 px sizes carry room names and temperatures). The sources have 25 distinct px sizes in 373 `font-size` declarations, none from a variable, and sizes of 3.5 to 5 px. A wall display is read from two metres. | read a temperature on the wall |
| L2 | High | M | **Text drawn straight on the 3D picture.** The brand sub-line, the "Rooms" header and the room rail (10 to 11 px, colour `#8aa0ad`) have no backing. Sampling the screenshot behind them, the median contrast is 3.7:1 and 65 % of the pixels are under 4.5:1 (rough: the region includes the Christmas tree; the point is that it varies from 1:1 to 7:1 with the camera). In Daylight the labels nearly vanish (`desktop-daylight.webp`). | see a room's temperature |
| L3 | Medium | M | **Touch targets.** Interactive elements under 44 px: 29 of 46 on the phone, 33 of 56 on the Pi, 29 of 52 at 1024x600 (about 60 %), 107 of 118 on desktop. Desktop is mouse territory; the compact layouts are not. The compact bar and menu tiles do reach 44 px. | tap reliably, wall panel |
| K1 | High | S | **Keyboard order.** In DOM order the first Tab stops are the room rail (12), the 14 device markers, then the top row; focus had not reached the dock after 80 presses. There is no skip link and no `main` landmark (0 `main`, 2 `nav`). With the Graphics panel open there was no `dialog` element or role on the page, so a screen reader is not told a panel opened. Focus rings are present (1 px accent outline plus a soft shadow) but thin on dark scenes. | operate without a mouse |
| K2 | Medium | S | **Esc is inconsistent** (N3) and a sheet does not return focus to the control that opened it on the regular layout (not measured; compact uses `useRestoreFocus`). | keyboard |

### Design system

| ID | Sev | Effort | Finding |
|---|---|---|---|
| D1 | Medium | L | **Drift.** 183 CSS files, 34.9 k lines. 22 distinct `border-radius` values (28 are pills); 96 `z-index` literals against 41 `var(--z-*)` although the doc says new CSS uses the variables; 81 hex literals outside the theme files; 8 distinct transition durations; 0 font sizes from a variable. Colour is the one solved part (tokens plus a contrast test); type, space, radius, elevation and motion are not. |
| D2 | Medium | L | **Two design languages.** The HUD is mono, upper case, cyan, corner brackets. The mobile dashboards are sans, glass cards, a purple accent (`phone-mobile-dashboard.webp`). Judge them separately; the owner may drop the dashboards. The configurator opened from the dock is a third look: a full-screen black page with a different header (`desktop-mobile-configurator.webp`). |
| D3 | Low | S | **Copy.** "Hidden layers", "Analysis (one at a time)", "Declutter", "Cut-away All", "Studio", "Garden" and "Twin 99" are not self-explanatory; the setting names are plain elsewhere (Graphics, Data and backups, Your plans). |

## Cost of the 20 most common tasks

Taps or clicks from the default Live view to the task done. **V** = counted in this audit on the fixture; **E** = estimated from the structure. Scrolls are listed separately. "Proposed" is what [ux-redesign-plan.md](ux-redesign-plan.md) targets.

| # | Task | Desktop now | Phone now | Pi now | Proposed (all) |
|---|---|---|---|---|---|
| 1 | Toggle a light | 2 (V: rail Devices, switch) | 3 (V: card, Devices, switch) | 3 | 2, or 1 on a marker |
| 2 | See a room's temperature | 0 | 0 | 0 | 0 |
| 3 | Replay yesterday | 3 (E: History, 24 hours, scrub) | 4 + 2 scrolls (E: More, History replay, 24 hours, scrub) | 4 + scrolls | 3 |
| 4 | Add a lamp | 4 (E) | 4 (E) | 4 (E) | 3 |
| 5 | Link an entity | 4 (E) | 4 (E) | 4 (E) | 3 |
| 6 | Change the graphics quality | 2 (V) | 3 + 4 screens of scroll (V) | 3 + scroll | 2 |
| 7 | Export a backup | 2 (V) | 3 + scroll (V) | 3 + scroll | 3 (Settings, Data, Export) |
| 8 | Change the theme | 3 via palette (V: Ctrl K, type, Enter); no visible door | 3 + scroll (More, Display, tile) | 3 + scroll | 2 (Settings, Appearance) |
| 9 | Close an open panel | 1 click on X; Esc fails for 14 of 17 (V) | 1 (Esc, swipe, X) | 1 | 1, Esc always works |
| 10 | Open Energy | 1 (V) | 2 (E) | 2 | 1 if pinned, else 2 |
| 11 | Set the thermostat | 2 (E) | 3 (E) | 3 | 2 |
| 12 | See who is home | 0 (House now card) | 1 (strip) | 1 | 0 to 1 |
| 13 | Enter a room | 1 (V) | 2 (V) | 2 | 1 |
| 14 | Walk through a room | 2 (E) | 3 (E) | 3 | 2 |
| 15 | Acknowledge an alert | 1 (V) | 1 (V) | 1 | 1 (after dedupe: one row) |
| 16 | Open Home health | 1 (V) | 2 (E) | 2 | 1 if pinned, else 2 |
| 17 | Switch to another plan | 2 (V: chip, row) | 2 (V) | 2 | 2 |
| 18 | Start Scenes | 1 (V) | 2 (E) | 2 | 1 if pinned, else 2 |
| 19 | Turn a layer on (Heat) | 2 (E: Layer segment is 1, Show vs Layer confusion) | 3 + scroll (E) | 3 + scroll | 2 |
| 20 | Find a setting you do not know | 3 (palette) | 2 + scroll, no search | 2 + scroll | 2 (Tools sheet search) |

The Pi columns follow the phone (same compact layout) and were not counted separately. Reading the table: desktop is already cheap for the doors it shows; the cost is **discoverability** (N1, N5) and **phone/Pi scrolling** (N6). The redesign makes four or five frequent tools one tap through pins and leaves the rest at two taps with a search field, rather than chasing zero taps everywhere.

## Responsive behaviour: what breaks between 390 and 1920

| Viewport | Layout | What breaks |
|---|---|---|
| 390x844 phone | compact, tiny | Menu button clipped (N9); room cards two-step (N8); 340 px of scene above a catalog sheet (`phone-catalog.webp`); alert takes 20 % (A1); hint toast truncated with an ellipsis; menu 4.6 screens (N6) |
| 800x480 Pi | compact, tiny | vertical budget (N7); alert (A1); room labels in the 3D picture collide ("PATIO", "BEDROOM", "LIVING & KITCHEN" overlap in `pi-live.webp`); panels cover half the width, which is acceptable |
| 1024x600 | compact, small | the bottom bar stretches four modes across 1024 px with large gaps while the scene loses 44+55 px; text 9.5 and 10.5 px (L1); good use of the left room column |
| 1366x768 | regular | the dock row (N1), the bottom stack (N4), left rail on the scene (L2), panels stacking (N3) |
| 1920x1080 | regular | HUD text stays 10 px while the picture grows (104 of 157 text elements under 11 px); the HUD itself covers only 19 % |

## Perceived performance

- First frames are a black page until the HUD appears whole; no skeleton, no brand mark (A3).
- States that wait for Home Assistant draw `--` and "no data" cells (House power, Indoor) with no distinction between "unknown", "loading" and "unavailable" (`desktop-live.webp`, right card).
- Toggles: not measured, because writes were blocked. A toggle that updates the marker and the count at once and rolls back on failure is a requirement of the plan.
- Mode change recreates the stage (`key={view === 'plan' ? 'plan' : 'scene'}` in `src/app/_shell/dashboard.tsx`): the picture is rebuilt; a cross fade or a retained last frame would hide it. What that costs is a question for the runtime performance work, not measured here.

## Mobile dashboards (judged separately)

Phone viewer: coherent and readable, big type, a good rhythm of cards (`phone-mobile-dashboard.webp`), a bottom tab bar with 5 tabs. Its accent (purple) is unrelated to the HUD theme and the tab bar floats over the cards. The configurator is a full screen black page that does not look like either language. If the dashboards are dropped, D2 disappears and the plan loses nothing; if kept, phase 8 of the plan aligns tokens only.

## Not verified

Real touch hardware, real GPU and Pi fps, real Home Assistant data, history, registry and WebSocket behaviour, the guest page (no guest link exists in the copy), screen-reader output (names and roles only were checked), real thumb reach, contrast of every theme on every panel (the unit test covers token pairs, not text over the 3D picture), optimistic toggles (writes blocked), the Plan inspector on touch. The walkthrough HUD was only looked at on desktop (clean, `d1366-walk` frame, not kept).

## Appendix: the probes

Run in the page console of a production build at the viewport under test. Repeat on 390x844 (touch), 800x480 (touch), 1024x600, 1366x768, 1920x1080.

```js
// Controls, small targets, unnamed controls, tiny text.
(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight; };
  const ints = [...document.querySelectorAll('button,[role=button],a[href],input,select,textarea,[role=tab],[role=switch],[role=checkbox]')].filter(vis);
  const small44 = ints.filter((e) => Math.min(e.offsetWidth, e.offsetHeight) < 44).length;
  const noName = ints.filter((e) => !(e.getAttribute('aria-label') || e.title || e.textContent.trim() || e.getAttribute('aria-labelledby'))).length;
  const sizes = {}; const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const seen = new Set(); let n;
  while ((n = tw.nextNode())) { const p = n.parentElement; if (!n.textContent.trim() || !p || seen.has(p) || !vis(p)) continue; seen.add(p);
    const f = Math.round(parseFloat(getComputedStyle(p).fontSize) * 2) / 2; sizes[f] = (sizes[f] || 0) + 1; }
  return { ints: ints.length, small44, noName, sizes };
})();

// Share of the viewport under HUD surfaces (background alpha >= 0.3, backdrop filter or image), 8 px grid.
(() => {
  const alpha = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return 0; const p = m[1].split(/[ ,\/]+/).filter(Boolean); return p.length >= 4 ? parseFloat(p[3]) : 1; };
  let tot = 0, cov = 0;
  for (let y = 4; y < innerHeight; y += 8) for (let x = 4; x < innerWidth; x += 8) { tot++;
    for (const e of document.elementsFromPoint(x, y)) {
      if (!e.closest('.chrome') || e.classList.contains('chrome')) continue;
      const s = getComputedStyle(e);
      if (alpha(s.backgroundColor) >= 0.3 || (s.backdropFilter && s.backdropFilter !== 'none') || s.backgroundImage !== 'none') { cov++; break; } } }
  return +(cov / tot * 100).toFixed(1);
})();
```

CSS counts (from the repo root): `font-size` declarations `grep -c 'font-size:'` over `src/**/*.css`; distinct values `grep -o 'font-size: *[0-9.]*px' | sort | uniq -c`; the same for `border-radius`, `z-index: *[0-9]` against `z-index: *var(`; hex literals outside `theme-*.css`. Esc test: open each dock panel by clicking its button, press Escape, compare the number of dock buttons with class `active` before and after. Keyboard test: press Tab 80 times from `document.body` and record `document.activeElement`.
