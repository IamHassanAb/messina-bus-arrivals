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
3. Review: Sourcery comments on the pull request when it opens and after new pushes. To ask again, comment `@sourcery-ai review`. When Sourcery is unavailable (its check says skipped, or never appears), ask Claude Code to review with the `pr-reviewer` agent, which comments on pull requests that Claude Code opened.
4. Answer every comment with a fix or a reason.
5. Read the diff yourself. The author can't approve their own pull request.
6. Merge with **Rebase and merge**, which keeps each commit. GitHub then deletes the branch.

When a change is done, how feedback is handled and how to undo a release: [STANDARDS](docs/STANDARDS.md).

## Tests
```
python -m unittest discover -s tests -v   # rules, timetable, live times
npm run test:e2e                          # the built page in Chrome or Edge, with accessibility
npm run lint                              # JavaScript and Vue
npm run coverage                          # how much of src/lib the tests reach
npm run size                              # the built site against its size limits
python scripts/check_sources.py           # the real services; reads each once
```
Python 3.11 and Node 22.13 or newer; run `npm ci` once. Add a test with every fix and feature.

## What runs on GitHub
| Workflow | When | Does |
|---|---|---|
| `ci` | Pull requests | Lint, unit, browser and accessibility tests, coverage and size limits, commit and changelog rules |
| `deploy` | Merge to `main`, and daily | The same tests; releases a new version; publishes and checks the site |
| `preview` | After `ci` passes on a pull request from a branch of this repository | Publishes a copy and links it from the pull request |
| `security` | Pull requests, merges and weekly | Scans the code with CodeQL |
| `sources` | Daily | Fails if the timetable ended, BusOne's data changed shape, its notices stopped or a map style is gone |

Releases: [VERSIONING](docs/VERSIONING.md).
