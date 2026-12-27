# Contributing

`main` is always releasable, and every change reaches it through a pull request.

## Branches
One branch per change, from `main`, named `type/short-description`: `feat/installable-app`, `fix/night-times`, `docs/roadmap`, `ci/...`, `chore/...`.

## Commits
[Conventional Commits](https://www.conventionalcommits.org): `type(scope): what it does`, in the imperative, 100 characters at most.

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.

```
fix(live): keep a late bus listed until its predicted time

It disappeared once its scheduled time passed.
```

One logical change per commit. Say why in the body when it isn't obvious.

## Pull requests
1. Push the branch and open a pull request; fill in the template.
2. The checks `test`, `browser` and `rules` must pass.
3. Review: read the diff on GitHub, and comment on anything unclear. The author can't approve their own pull request, so reading it is the review until there is a second person.
4. Merge with **Rebase and merge**, which keeps each commit, then delete the branch.

## Tests
```
python -m unittest discover -s tests -v   # rules, timetable, live times
node --test tests/e2e.mjs                 # the page in Chrome or Edge
python scripts/check_sources.py           # the real services; reads each once
```
Python 3.11 and Node 22; no packages to install. Add a test with every fix and feature.

## What runs on GitHub
| Workflow | When | Does |
|---|---|---|
| `ci` | Pull requests | Lint, unit and browser tests, commit and changelog rules |
| `deploy` | Merge to `main`, and daily | The same tests, then publishes and checks the site |
| `sources` | Daily | Fails if the timetable ended, BusOne's data changed shape or the map library no longer matches |

Releases: [VERSIONING](docs/VERSIONING.md).
