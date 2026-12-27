# Options not used in version 1

Recorded 2026-12-27. Version 0.1 is static-first ([ARCHITECTURE](ARCHITECTURE.md)). A FastAPI backend is planned for 0.4.0 ([ROADMAP](ROADMAP.md)); the hosting choices below still apply. Prices and terms were read from vendor pages that day and nothing was signed up for, so recheck before relying on them.

## When to revisit
- BusOne objects to every phone polling it.
- A feature needs a server: alerts, accounts, history, a central rate limit.

## Option A: backend on Render

```mermaid
flowchart LR
  U[Phone browser] --> FE[Frontend: Vercel or GitHub Pages]
  FE --> API[FastAPI on Render]
  API -->|timetable| DB[(Supabase Postgres)]
  API -.optional cache.-> KV[(Render Key Value)]
  API -->|live feed, on demand| BO[BusOne GTFS-RT]
  GH[GitHub Actions, daily] -->|import| DB
```

- Design: [API](API.md), [DATA-MODEL](DATA-MODEL.md), decisions 003 to 006 and 013 to 017 in [DECISIONS](DECISIONS.md). The snapshot holds the same information, so switching is not a rewrite.
- Key Value is optional: with one instance an in-process cache does the same job. The app should work when no cache address is set.
- Frontend on [Vercel Hobby](https://vercel.com/docs/plans/hobby): free for non-commercial use. It can also run server code, which GitHub Pages cannot.

Render free limits ([docs](https://render.com/docs/free), [pricing](https://render.com/pricing)):
- Sleeps after 15 minutes without requests; about a minute to wake.
- 512 MB memory, 0.1 CPU, 750 instance hours a month, 5 GB outbound traffic a month.
- Key Value: 25 MB, one free instance, emptied on restart.
- Free Postgres expires after 30 days, so keep Supabase.

## Hosting alternatives

| Option | Cost | Card | Stays awake | Server to maintain |
|---|---|---|---|---|
| [Render + Key Value](https://render.com/docs/free) | Free | No | No | No |
| [Heroku student offer](https://www.heroku.com/github-students/) | $13 a month of credit; Basic plus Key-Value Mini is about $10 | Yes | Yes (Basic) | No |
| [Northflank Sandbox](https://northflank.com/pricing) | Free | Yes | Yes | No |
| [Azure for Students](https://azure.microsoft.com/en-us/free/students) VM | Free 12 months, renewable while a student; $100 credit | No | Yes | Yes |
| [Oracle Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) VM | Free | Usually | Yes; idle machines can be reclaimed | Yes |
| [Upstash Redis](https://upstash.com/pricing/redis) (cache only) | Free | No | Deleted after about 30 idle days | No |

Student offers come through the [GitHub Student Developer Pack](https://education.github.com/pack) and Azure for Students. No student offer from Render was found. Heroku's pages disagree on whether its offer lasts 12 or 24 months.

A VM also needs HTTPS set up, or a page on another host cannot call it.

## App builders
Not used (decision 023).

| Tool | Why not |
|---|---|
| [Lovable](https://lovable.dev/pricing) | New apps render on a server, which GitHub Pages cannot run; limited free credits |
| [Base44](https://base44.com/pricing) | Apps depend on its backend; scheduled jobs need a paid plan |
| [Replit](https://replit.com/pricing) | No free plan for new users |
| [Bolt.new](https://bolt.new/pricing), [v0](https://v0.app/pricing) | Not needed; v0 builds in Next.js |
