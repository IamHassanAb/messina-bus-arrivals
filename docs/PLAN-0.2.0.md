# Plan for 0.2.0: Vue, new pages, online

Status: built and released 2026-12-28, agreed 2026-12-27. Each step below is one pull request, built as written. A change of mind goes into this file first.

## Done when
- Home, the bus app, Contact and Privacy work and look right on phones, tablets, laptops and large screens.
- The bus app does everything 0.1 does (checklist below).
- Home, Contact and Privacy have their 3D scenes, and each page is complete without them.
- Every pull request from a branch of this repository gets a preview link, and the site can be published from `main`. Forks and Dependabot get the checks but no preview, because GitHub keeps the secrets from them.

## Not in 0.2.0
Installing as an app, offline use and favourites (0.3.0). The backend (0.4.0). So the pages must not promise any of these yet: the design's "Works when the signal drops" and "Put it on your home screen" texts wait for 0.3.0. Their two camera views stay, with a short line that is true in 0.2.0 and a button to the bus app.

## Design reference
The clickable mock-up of 2026-12-27 is the reference for looks, layout and the 3D scenes. It is a private artifact of the owner's; a local copy is in `reports/design/` (not committed). Where the mock-up and this plan differ, this plan wins.

## Tools
| For | Choice | Not using, and why |
|---|---|---|
| Pages | Vue 3 and Vite, plain JavaScript | TypeScript: the modules and tests are JavaScript already |
| Routing | One HTML file per page | Vue Router: four pages don't need it, and any static host serves files |
| State | Composables | Pinia: the only shared state is the chosen stop and the theme |
| Style | One file of colour tokens plus component styles | CSS and component libraries: the design is our own |
| Map | `maplibre-gl` from npm, loaded after the arrivals | jsDelivr: it made the browser tests flaky. Replaces that part of decision 024 |
| 3D | `three` from npm, loaded on Home, Contact and Privacy, never by the bus app | A CDN, for the same reason |
| Fonts | Fraunces and JetBrains Mono from `@fontsource` packages | Google Fonts: visitors' addresses would reach Google |
| Tests | `node:test` with the installed Chrome, as now | Playwright: a large install for what we already do |

Versions are fixed by `package-lock.json`. Dependabot also watches npm from step 2.

## Folders
```
web/
  index.html            Home
  app/index.html        the bus app
  contact/index.html
  privacy/index.html
  live-test.html
  public/data/          config.json; snapshot.json is built here, not committed
  src/
    lib/                engine.js feed.js live.js places.js vehicles.js
    pages/              one small entry file per page
    views/              HomeView AppView ContactView PrivacyView
    components/         SiteHeader SiteFooter ThemeToggle StopSearch NearbyStops
                        LiveStatus DepartureList RouteBadge StopMap
    composables/        useTimetable useArrivals useLocation useTheme
    map/stopMap.js      today's map.js
    scene/              world.js landmarks.js traffic.js camera.js index.js
                        contact.js privacy.js
    styles/             tokens.css base.css
vite.config.js          root web/, output dist/, one input per HTML file
```
The modules in `lib/` move without changes to their logic. The one edit: `/app/` must not look for data under `/app/data/`, so both `data/snapshot.json` and `data/config.json` are fetched from Vite's base address.

## Screens
| | Phone | Tablet held upright | Tablet sideways, laptop | 1700 px and wider |
|---|---|---|---|---|
| Home | Words on top, scene below, cards at the bottom | The same, cards centred | Words and cards left, scene right | Larger type and cards |
| Bus app | Map on top (42%), arrivals scroll below | The same | Side panel (280–400 px) beside a full-height map | The same |
| Contact | One column: words, drawing, tiles | The same, tiles in two columns | Words left, drawing right, tiles below | Centred, at most 1100 px |
| Privacy | One column: words, drawing, tiles | The same, tiles in two columns | Words left, drawing right, tiles below | Centred, at most 1100 px |

Layout switches:
- Bus app stacks at `(max-width: 640px), (max-width: 1000px) and (orientation: portrait)`.
- Home uses the upright arrangement at `(max-width: 720px), (orientation: portrait)`.
- Contact and Privacy stack at `(max-width: 900px), (orientation: portrait)`; their tiles become one column at `760px`.

On every page: nothing scrolls sideways at 320 px, controls are at least 44 px high on touch screens, everything works from a keyboard, and light and dark follow the device with a switch to override.

## Bus app: nothing may be lost
- [ ] `?stop=103` opens that stop; the address follows the chosen stop
- [ ] Search by name or number, with suggestions
- [ ] "Near me": permission refused, rough location and no HTTPS each say what happened
- [ ] Tapping a stop on the map; "Which stop?" when two are too close to tell apart
- [ ] Both sides of a road together, headed "Towards …", with lines and next stop
- [ ] Live or scheduled on every row; late or early; `≈`; "tomorrow"; "Show more"
- [ ] The live status line, including switched off and unavailable
- [ ] Buses on the way: count, "Show on map", and the next one framed once
- [ ] Warnings for an ended or provisional timetable; the "Data built" line
- [ ] Hide and show the map; the map steps aside while typing on a phone; "Zoom in to see stops"
- [ ] Redraws every 10 s and fetches live data every 30 s; both pause when the tab is hidden
- [ ] "Try again" if the timetable fails; arrivals work if the map fails
- [ ] Credits, version and "Report a problem"

New, from the mock-up: "Stops close by" under the arrivals.

## Home: the 3D scene
- The words and buttons show first. The scene loads afterwards and the page is complete without it, including where WebGL is missing.
- One camera view per section: the Strait, a stop, the map from above, the Duomo, the university, Torre Faro, the whole Strait again.
- "Pause motion" button. With reduced motion set on the device, nothing moves and the camera jumps.
- Nothing is drawn while the tab is hidden or another page is open.
- The mock-up draws hundreds of small objects. Join the still ones by colour, so phones have less work. Try it on a real phone before merging.
- The university section has a button to open stop 103 and shows no made-up times. The one example arrivals board is labelled as an example.

## Contact and Privacy: the 3D drawings
- Each has one fixed view in a box of its own. Only the moving parts move; "Pause motion" and reduced motion stop them.
- **Contact:** letters fly from a post box on the quay to the Madonna of the Letter, Messina's patron, on her column in the harbour. It is the Home scene seen from one spot.
- **Privacy:** a phone and a laptop exchange data with BusOne, OpenFreeMap and the site host. The location pin sits under a dome, marked "GPS position: not sent". "Near me" centres the map on the user, so the OpenFreeMap name and the words both say that the map images it serves show roughly where that is.
- The Privacy drawing may show only what the app really does. A change to what the app calls or sends (such as the 0.4.0 backend) updates the drawing and the words in the same pull request.
- Each drawing has a text description for screen readers, and the words on the page say everything the drawing does. Without WebGL the box is not shown.
- In small boxes the names shorten, so they don't cover the drawing.

## Checks
| Check | How | Added in |
|---|---|---|
| Unit tests | As now, with new paths | 2 |
| Browser tests | Against the built `dist/` | 2 |
| Lint | ESLint with the Vue rules; ruff stays | 4 |
| Coverage of `lib/` | `node --test --experimental-test-coverage`; the floor is what is measured then | 4 |
| Accessibility | `axe-core` run inside the browser tests, on every page | 4 |
| Size | Compressed size of each page's files; limits set from the first real build | 4 |
| Screen sizes | Every page at 320×640, 390×844, 844×390, 820×1180, 1366×768 and 1920×1080: nothing sideways, main controls visible, no errors | 6, extended in 7 |

The required checks keep their names (`test`, `browser`, `rules`), so branch protection needs no change.

## Steps
Each is a branch and a pull request, merged before the next starts. Claude asks before the first commit of each; merging is the owner's.

1. **`docs/plan-0.2.0`**: this plan and the roadmap.
2. **`build/vite`**: move `site/` to `web/`, build with Vite, no visible change. Everything that names `site/` changes with it: the output path in `build_snapshot.py`, the tests, `check_change.py`, `check_sources.py`, `ci.yml`, `deploy.yml` (which then publishes `dist/`), `.gitignore` and the documents. The footer takes the version from `package.json`, and Dependabot starts watching npm. *Done when the 8 browser tests pass against `dist/` and nothing still points into `site/`.*
3. **`ci/cloudflare`**: preview links on pull requests, and publishing from `main` and on the daily run, so the timetable stays fresh. Both are skipped until the secrets exist; publishing stays off until a repository variable is set. The GitHub Pages job goes in the same step: it was never switched on. *Needs the owner: a free Cloudflare account, two secrets added in GitHub's settings, `bus.hassanab.com` added to the Pages project and its DNS record.* Later steps don't wait for this.
4. **`ci/quality`**: lint, coverage, accessibility and size checks.
5. **`refactor/vue-app`**: the bus app in Vue at `/app/`, same look. Until step 7 adds Home, `/` goes to `/app/`. `/?stop=…` goes to `/app/?stop=…` then and afterwards, so old links keep working. *Done when the checklist above is ticked.*
6. **`feat/theme-and-layout`**: colours, fonts, header, footer, theme switch; the laptop layout and "Stops close by"; screen-size tests.
7. **`feat/pages`**: Contact, Privacy and Home with words only. Privacy is checked against what the built site really calls and stores.
8. **`feat/home-scene`**: the Home scene, ported from the mock-up.
9. **`feat/page-scenes`**: the Contact and Privacy drawings.
10. **`chore/release-0.2.0`**: version and changelog.

## Risks
- **The timetable ends on 31 December 2026.** Until ATM publishes a new one there is little to show. Building and publishing go on; the site says when the timetable has ended.
- **The 3D scene may be slow on older phones.** Measured in step 8; the fallback is fewer buildings, then no scene on small screens.
- **The live feed from a new address.** Run `live-test.html` on the first preview link.

## Decided on 2026-12-27
1. Map and 3D libraries come from npm, not a CDN (decision 032).
2. "Offline" and "install" stay off the Home page until 0.3.0.
3. The address is `bus.hassanab.com` (decision 033).
4. Publishing doesn't wait for ATM's new timetable (decision 033).
