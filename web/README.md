# The website

A phone-first page for ATM Messina bus stops: a map, the next buses at a stop with live times where available, the buses on their way to it, and the stops near you. It is built with Vue and Vite in plain JavaScript, with no server of its own. What gets published is the built `dist/` folder.

Buses only. The full-day timetable is not built yet.

## Run it
From the project root, with Python 3.11 and Node 22.13 or newer:
```
npm ci
python scripts/build_snapshot.py
npm run dev
```
Open the address it prints, then `/app/?stop=103` for one stop. `live-test.html` checks that the browser can reach the live feed, and `location-test.html` shows what it reports as your position. `npm run build` then `npm run preview` shows the site as it will be published.

To try it on a phone on the same Wi-Fi, run `npm run dev -- --host` and open the network address it prints. "Near me" needs HTTPS or `localhost`, so it won't work this way.

## Files
| File | What it does |
|---|---|
| `app/index.html`, `src/pages/app.js` | The bus app's page |
| `index.html`, `contact/`, `privacy/` | Home, Contact and Privacy; old `/?stop=` links go on to the app |
| `src/scene/` | The three.js drawings on Home, Contact and Privacy, fetched after the words. The Privacy one may show only what the app really does |
| `src/views/AppView.vue` | Connects the parts |
| `src/components/` | Header, search, nearby list, live status, departures, directions, map, footer |
| `src/composables/` | Loading the timetable; the clock that refreshes the page |
| `src/styles/tokens.css`, `base.css` | Colours, fonts and layout |
| `src/lib/board.js`, `format.js` | What a stop's board says |
| `src/lib/engine.js` | Scheduled departures from the timetable |
| `src/lib/live.js` | Lays live predictions over them |
| `src/lib/feed.js` | Fetches the live feeds |
| `src/lib/vehicles.js` | Picks the buses still on their way to a stop |
| `src/lib/places.js` | Pairs the two sides of a road; finds nearby places |
| `src/lib/search.js` | Finds stops by name, number or line |
| `src/lib/locate.js` | Waits for a position worth using, for "Near me" |
| `src/lib/track.js` | Follows the position while live position is on |
| `src/lib/router.js` | Finds journeys from one point to another |
| `src/lib/journey.js` | Lays live times over a journey |
| `src/lib/path.js` | Where a journey runs on the map |
| `src/data/landmarks.json` | The well-known places offered as destinations |
| `src/map/stopMap.js` | The map |
| `public/data/snapshot.json` | The timetable; built, not committed |
| `public/data/paths.json` | The lines' paths; built with it |
| `public/data/config.json` | Switches live data on or off |

## What you see
- **A time marked "live"** comes from BusOne's prediction for that bus, with how late or early it is. `≈` means the prediction is an estimate.
- **A time marked "scheduled"** comes from ATM's timetable only. Many running buses have no live data, so this does not mean a bus is not coming.
- **A line number moving on the map** is a bus that still has to pass the chosen stop. When you pick a stop, the map zooms to fit the one due there first; if none of them has a time, the one with fewest stops to go. "Show on map" fits them all. Its position is usually one or two minutes old; tap it for the age and how many stops come first. Buses that don't report which stop they are heading to are left out, so there may be more than you see.
- **Both sides of a road** are listed together when the two stops are within 30 m and each is the other's nearest.

- **Directions** shows up to three ways from here, or a chosen start, to a destination.

Exact rules: [ARRIVAL-RULES](../docs/ARRIVAL-RULES.md), [JOURNEY-RULES](../docs/JOURNEY-RULES.md). Data format: [DATA-CONTRACT](../docs/DATA-CONTRACT.md).

## When something fails
| Problem | What happens |
|---|---|
| Live feed unreachable or older than 60 s | Scheduled times only, and the page says so |
| Bus positions unreachable | No buses on the map; times are unaffected |
| Map library cannot load | No map; search, arrivals and "Near me" still work |
| Only a rough position (over 250 m) | No stops listed as near you; the map shows the circle, up to 5 km, and the position can be set by hand |
| Map tiles unreachable | Stops on a blank background |
| Weekly timetable ended | A warning from the next day; only dates added later are shown |
| Timetable file cannot load | An error with "Try again" |

A phone clock that is far out makes times wrong and can make live data look stale.

## Switching live data off
Set `{"live_overlay": false}` in `public/data/config.json` and deploy. Pages opened after that send nothing to BusOne.

## Publish your own copy
1. Fork the repository.
2. In Cloudflare, create an API token with the one permission *Account · Cloudflare Pages · Edit*.
3. In the fork's settings, add the Actions secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and the Actions variable `DEPLOY_SITE` with the value `true`. Change `PROJECT` in `.github/workflows/publish.yml` if the name is taken.
4. Enable the workflows. `deploy` tests, builds the timetable and publishes, on every change to `main` and once a day. `preview` makes a copy for each pull request from a branch of your repository, once its checks pass.

Publishing with these workflows has not been tried yet.

## What leaves the phone
| To | What | When |
|---|---|---|
| BusOne | Requests for live times and bus positions, naming this project and the page's address; a connection held open while the map is shown, over which nothing is sent | Every 30 s while a stop is on screen; positions only while the map is shown, and also when BusOne says there are new ones |
| OpenFreeMap | Requests for the map images around what you look at | While the map is used |

As with any website, these services see your IP address. Your location is used in the browser to find nearby stops and is not sent by the app, but the map tiles it then loads show roughly where you are looking, and with live position on, roughly your path. There are no accounts, cookies or analytics.

## Credits
- Live data and timetable copy: [BusOne](https://busone.app) e fonte originale, non-commercial use only.
- Timetable: Azienda Trasporti Messina S.p.A. No explicit reuse licence for it has been verified.
- Vehicle numbers in BusOne's feed come from a feed published by Annacati under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); this app does not show them.
- Map: [OpenFreeMap](https://openfreemap.org), © [OpenMapTiles](https://openmaptiles.org), data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
- Map library: [MapLibre GL JS](https://maplibre.org).
- The licences of the libraries and fonts in the built site are in `third-party-licences.txt`, which the build writes and the footer links.

The code is under the [MIT licence](../LICENSE), which does not cover any of the data above. This is not an official ATM app.
