# Risks and open questions

Status: draft v0.4 · 2026-12-29

## Settled by "keep it simple"
Defaults I applied; tell me if any is wrong. See [DECISIONS](DECISIONS.md).
- Static-first (022), no app builders (023). No server, database, own domain, backups or staging.

## Open questions

### Q1. Project name
Must not suggest it is BusOne's product. Working name: `messina-bus-arrivals`. No architecture effect.

### Q2. Identification for BusOne request headers (settled)
The project name and repository URL, never a personal address (022).

### Q5. Reuse emails to ATM and BusOne
Blocks only the public launch.
- If they agree: add credits and any required wording. No architecture change.
- If BusOne refuses: scheduled-only product; the live overlay stays behind its switch.
- If ATM refuses: the timetable source must change. The largest unknown.

### Q7. Map tile provider (settled)
OpenFreeMap (decision 024): free and keyless, with no uptime guarantee. If it is down the stops still show on a blank map.

### Q9. Licence
Suggestion: MIT for the code. It covers code only; ATM and BusOne data keep their own terms, which the README must say.

### Q10. What validation material goes into the public repository
The validation scripts and recordings include scraped Smart Pole data, whose terms are unchecked. Suggestion: keep the pole scripts and recordings out of the public repository until ATM's terms are known. Publish only the BusOne and timetable replay data and the summary reports.

## Risks
| Risk | Impact | Mitigation |
|---|---|---|
| Nobody actively maintains it | Slow fixes; the hosted instance may stop | Simple design; unattended failure modes table in [PILLARS](PILLARS.md); README says best effort and invites forks |
| BusOne revokes access or changes terms | No live data | `scheduled_only` mode; credit and contact BusOne |
| No open licence for ATM's data | Public launch blocked | Contact ATM before launch; credit ATM |
| Timetable expires 31 Dec 2027 | Wrong or no arrivals | Daily build; `timetable_expired` state |
| ATM's 2027 calendar gets some holidays wrong ([DATA-SOURCES](DATA-SOURCES.md)) | Buses listed that will not run | The build corrects 1 January and the app says so (decision 047); Easter Monday and 4 October are open |
| BusOne may extend a missing period by reusing weekdays | A stale timetable looks valid | Read `provisional` in its `status.json`; warn when true |
| Live coverage is partial | Users see "scheduled" for buses that are live | Clear labelling; never imply completeness |
| OpenFreeMap is down or changes | No background map, or no map | Arrivals and search work without the map |
| Every open page polls BusOne | BusOne may object or block | 30 s polling only while visible; config switch; backend in [OPTIONS](OPTIONS.md) |
| GitHub may disable the scheduled build after long repository inactivity | Timetable goes stale | The page shows the build date; re-enable the workflow; check GitHub's current rule |
| Free-tier terms change | Cost or limits change | Keep the code portable; recheck before launch |
| Validation covers about 30 minutes at 5 stops | Unknown peak, evening and Sunday behaviour | Run those windows before the public launch |
