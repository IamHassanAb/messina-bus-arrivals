# Versioning

The app follows [Semantic Versioning 2.0.0](https://semver.org): `MAJOR.MINOR.PATCH`. The current version is **0.1.1**.

| Part | Raise it when |
|---|---|
| MAJOR | After 1.0.0, something people rely on breaks: saved links such as `?stop=103`, saved favourites, the API, or what someone running their own copy must set up |
| MINOR | A feature is added |
| PATCH | Something is fixed and nothing is added |

`0.x` means the app is not launched to the public yet, and a MINOR version may change anything. `1.0.0` is the public launch.

## Releasing
1. Set the version in `package.json` and in the footer of `site/index.html`. A test fails if they differ.
2. Add the changes to [CHANGELOG](../CHANGELOG.md).
3. Run the tests and merge to `main`.
4. Tag that commit `vX.Y.Z` and push the tag.

## Numbers that are separate
- `format` in `data/snapshot.json` counts changes to the data file's layout.
- The backend's paths will start `/api/v1`; that number changes only if old pages could no longer use them.

What each version contains: [ROADMAP](ROADMAP.md).
