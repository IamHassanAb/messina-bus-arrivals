# messina-bus-arrivals (working name)

A web app for ATM Messina bus stops: pick a stop, see the timetable and live arrivals. A static site with no backend: a daily build produces the data and the browser does the rest. Version 0.2.0, an early stage, online at <https://messina-bus-arrivals.pages.dev/>. Next: [ROADMAP](docs/ROADMAP.md). How the site works: [web/README](web/README.md).

Open source ([MIT](LICENSE)) and run best-effort by one person: no support or uptime promises, and anyone is welcome to run their own copy.

## Run it locally
Needs Python 3.11 and Node 22.13 or newer.
```
npm ci
python scripts/build_snapshot.py
npm run dev
```
Open the address it prints, then `/app/?stop=103` for one stop. `live-test.html` checks the live feed.

Tests: `python -m unittest discover -s tests -v`, and `npm run test:e2e` for the built page in Chrome or Edge. To compare the browser engine with the Python reference on a real timetable: `python tests/parity.py gtfs.zip`. Changes go through pull requests: [CONTRIBUTING](CONTRIBUTING.md).

## Documents (`docs/`)
| File | Topic |
|---|---|
| [VISION](docs/VISION.md) | Why and for whom; scope of version 1 |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | Components, flows, topology |
| [DATA-SOURCES](docs/DATA-SOURCES.md) | Sources, terms, validation evidence |
| [DATA-CONTRACT](docs/DATA-CONTRACT.md) | Published files and how the live feed is read |
| [ARRIVAL-RULES](docs/ARRIVAL-RULES.md) | How arrivals are computed |
| [JOURNEY-RULES](docs/JOURNEY-RULES.md) | How journeys between two places are found |
| [PILLARS](docs/PILLARS.md) | The 8 production pillars, sized for an unattended project |
| [DECISIONS](docs/DECISIONS.md) | Decision log |
| [PROPOSAL-static-first](docs/PROPOSAL-static-first.md) | Why static-first was chosen |
| [OPTIONS](docs/OPTIONS.md) | Routes not used now: backend, other hosting, app builders |
| [API](docs/API.md), [DATA-MODEL](docs/DATA-MODEL.md) | Backend option only |
| [RISKS-AND-OPEN-QUESTIONS](docs/RISKS-AND-OPEN-QUESTIONS.md) | What is undecided or could go wrong |
| [ROADMAP](docs/ROADMAP.md) | What each version contains |
| [VERSIONING](docs/VERSIONING.md), [CHANGELOG](CHANGELOG.md) | Version numbers and what changed |
| [background/](docs/background/) | Dated snapshots of the validation work |

Rule: the architecture document holds architecture only. Anything else goes in its own file.

## Licence and credits
The code is under the [MIT licence](LICENSE). The licence does not cover the timetable, live data or map, which belong to their sources and have their own terms: see [credits](web/README.md#credits). This is not an official ATM app.
