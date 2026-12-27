# Boot-time simulation (2026-12-26)

Question (Q6): how should the API get the timetable into memory when it starts, and does it matter?

Script: `boot_simulation.py` in the validation workspace (`atm_validation_output/claudscriptse/`). Nothing here talks to Supabase or Render.

## What was measured and what was modelled
- **Measured** on the owner's laptop, median of 5 runs: CPU work (parsing, building rows into the in-memory index, decompressing), memory, file sizes. SQLite stood in for Supabase Postgres.
- **Modelled:** network (10 ms round trip, 5 MB/s) and the slower CPU of a free Render instance. Render lists the free plan as 512 MB RAM and 0.1 CPU ([Render compute plans](https://render.com/docs/compute-plans)). A 0.1 CPU share could be up to about 10 times slower than this laptop, so results are shown at 1x, 3x and 10x.
- **Not measured:** the real Postgres driver (assumed up to 3 times slower than SQLite per row), Render's real CPU throttling, Python and FastAPI import time.

## Strategies
| | What happens at start-up |
|---|---|
| **A. Tables** | Read the timetable tables from Postgres, build the in-memory index |
| **B. Snapshot** | Ingest also writes one compressed JSON file of the ready-made index to Supabase Storage; the API downloads and unpacks it |
| **C. Zip** | The API downloads and parses the GTFS zip itself (today's prototype) |
| **D. Nothing** | No loading; every request queries Postgres for that stop |

## Results

| Strategy | Measured CPU (laptop) | Modelled boot at 1x / 3x / 10x CPU | Memory | Transfer |
|---|---|---|---|---|
| A. Tables | 0.21 s | 1.0 / 1.4 / 2.9 s | 19 MB | about 3.6 MB of rows |
| B. Snapshot (JSON, gzip) | 0.11 s | 0.3 / 0.5 / 1.2 s | 19 MB (28 MB peak) | 0.80 MB file |
| C. Zip | 0.54 s | 1.2 / 2.3 / 6.0 s | 21 MB | 3.26 MB zip |
| D. Per request | 4 ms query | 14 / 22 / 50 ms per request | none | rows for one stop |

If the real Postgres driver is 3 times slower than SQLite per row, strategy A at 10x CPU becomes about 7 s.

## Reading the results
- **Every strategy boots in seconds, even in the worst case.** Waking a sleeping Render service takes about a minute ([Render](https://render.com/articles/do-render-apps-sleep-or-have-cold-starts)), so the load method adds a few percent to a cold start. Boot speed should not decide this.
- **A (tables) is the simplest sound choice.** The database is already the source of truth, constraints guard the data, and nothing extra has to stay in sync.
- **B is fastest but adds an artifact** that must always match the active feed. Use JSON, never pickle, for anything downloaded.
- **C needs no database at boot** but re-parses on every wake and leaves the API depending on the source file's format.
- **D is the only strategy that keeps working-set memory at zero,** but every request depends on Supabase being awake and about 10 ms away. With A, B or C the API keeps serving scheduled arrivals from memory even while Supabase is paused or down.
- Earlier "5 s load" figure came from running with memory tracing on, which slows Python; the real figure is about 0.5 s.

## Recommendation
Strategy A, with B kept as an option if measured boot time on the real Render instance turns out to matter. Re-measure on Render after the first deploy.
