# Standards

Every change, however small, takes the path in [CONTRIBUTING](../CONTRIBUTING.md). This page says when a change is done, what happens to feedback and how to undo a release.

## Done means
- A new or changed test covers it, or it has nothing to test.
- The checks pass.
- Every review comment is answered: fixed, or closed with the reason why not.
- It has been tried in a browser, if it changes what users see.
- `CHANGELOG.md` and the docs say what changed.
- It contains nothing private or scraped.

## Feedback
**From review.** Sourcery comments on the pull request. Fixes go on the same branch as new commits, so the discussion stays readable.

**From users.** GitHub has forms for a wrong time, a fault or an idea. The footer of the app has a "Report a problem" email link, for users without a GitHub account.
1. Try to reproduce it.
2. Open an issue. Issues are public, so a report that came by email is rewritten without the sender's name or address.
3. Fix it through a pull request that says `Fixes #number`.
4. Tell the sender.

## Undoing a change
**Always: revert it through a pull request.** From a new `fix/...` branch:
```
git revert --no-commit <first>^..<last>
git commit -m "revert: what is being taken out"
```
Add a `CHANGELOG.md` line if the app changes. A tag is never moved: the fix ships as the next PATCH version.

**Quicker, once the site is published:** in Actions, open the last good `deploy` run and choose "Re-run all jobs". The next merge or the nightly rebuild publishes `main` again, so merge the revert too.

**If the fault is in BusOne's live data:** set `live_overlay` to `false` in `web/public/data/config.json`, by pull request.

## Not in place yet
| What | When |
|---|---|
| Code style, coverage, accessibility, speed and size limits | With Vue, 0.2.0 |
| A preview link on every pull request (Cloudflare Pages) | With Vue, 0.2.0 |
| Uptime and error alerts | When the app is public. Anything that receives data from users must be named on the Privacy page |
