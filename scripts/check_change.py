"""Rules for a pull request: clear commit subjects, and a changelog entry when the app changes.

    python scripts/check_change.py origin/main     # PR_TITLE is checked too, if set
"""
from __future__ import annotations

import os
import re
import subprocess
import sys

# https://www.conventionalcommits.org: type(scope)!: what it does
SUBJECT = re.compile(r"(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([a-z0-9-]+\))?!?: \S.*")
LONGEST = 100


def changes_the_app(path: str) -> bool:
    if path in ("scripts/build_snapshot.py", "vite.config.js"):
        return True
    return path.startswith("web/") and path != "web/README.md" and not path.startswith("web/public/data/")


def problems(subjects: list[str], files: list[str]) -> list[str]:
    found = [f"not a Conventional Commit subject (see CONTRIBUTING.md): {subject!r}"
             for subject in subjects if not SUBJECT.fullmatch(subject) or len(subject) > LONGEST]
    if any(changes_the_app(path) for path in files) and "CHANGELOG.md" not in files:
        found.append("the app changed but CHANGELOG.md did not; add a line under 'Unreleased'")
    return found


def git(*args: str) -> list[str]:
    output = subprocess.run(["git", *args], check=True, capture_output=True, encoding="utf-8").stdout
    return [line for line in output.splitlines() if line]


def main() -> int:
    base = sys.argv[1]
    subjects = git("log", "--no-merges", "--format=%s", f"{base}..HEAD")
    if os.environ.get("PR_TITLE"):
        subjects.append(os.environ["PR_TITLE"])
    found = problems(subjects, git("diff", "--name-only", f"{base}...HEAD"))
    for problem in found:
        print(problem, file=sys.stderr)
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
