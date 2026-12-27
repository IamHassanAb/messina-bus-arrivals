# Versioning

The app follows [Semantic Versioning 2.0.0](https://semver.org): `MAJOR.MINOR.PATCH`. The current version is **0.1.2**.

| Part | Raise it when |
|---|---|
| MAJOR | After 1.0.0, something people rely on breaks: saved links such as `?stop=103`, saved favourites, the API, or what someone running their own copy must set up |
| MINOR | A feature is added |
| PATCH | Something is fixed and nothing is added |

`0.x` means the app is not launched to the public yet, and a MINOR version may change anything. `1.0.0` is the public launch.

## Releasing
Every pull request that changes the app adds a line under "Unreleased" in [CHANGELOG](../CHANGELOG.md). To release:

1. On a `chore/release-X.Y.Z` branch, set the version with `npm version X.Y.Z --no-git-tag-version` (the page footer reads it from `package.json`), and give the "Unreleased" section the version and date, all in one commit.
2. Merge it by pull request ([CONTRIBUTING](../CONTRIBUTING.md)).
3. After the tests pass on `main`, the `deploy` workflow tags the commit that set the version `vX.Y.Z` and publishes a GitHub release with that section as its notes.

## Numbers that are separate
- `format` in `data/snapshot.json` counts changes to the data file's layout.
- The backend's paths will start `/api/v1`; that number changes only if old pages could no longer use them.

What each version contains: [ROADMAP](ROADMAP.md).
