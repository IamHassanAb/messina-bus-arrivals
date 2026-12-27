"""Publishes a GitHub release when package.json names a version that has none.

Run by the deploy workflow after the tests pass on main. The notes are that version's section of
CHANGELOG.md. A missing tag is created on the commit that set the version.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def version() -> str:
    return json.loads((ROOT / "package.json").read_text("utf-8"))["version"]


def notes(changelog: str, wanted: str) -> str:
    """The lines under '## <wanted>', or nothing."""
    section = re.search(rf"^## {re.escape(wanted)}(?: [^\n]*)?\n(.*?)(?=^## |\Z)", changelog, re.M | re.S)
    return section.group(1).strip() if section else ""


def released(tag: str) -> bool:
    """A tag alone is not enough: versions tagged by hand have no release yet."""
    return subprocess.run(["gh", "release", "view", tag], capture_output=True).returncode == 0


def tagged(tag: str) -> bool:
    return bool(subprocess.run(["git", "ls-remote", "--tags", "origin", f"refs/tags/{tag}"],
                               check=True, capture_output=True, encoding="utf-8", cwd=ROOT).stdout.strip())


def version_commit() -> str:
    """So that a later merge, finishing its tests first, cannot take the tag."""
    # -S looks for this number appearing, so moving or reformatting the line does not count.
    return subprocess.run(["git", "log", "-1", "--format=%H", f'-S"version": "{version()}"', "--", "package.json"],
                          check=True, capture_output=True, encoding="utf-8", cwd=ROOT).stdout.strip()


def main() -> int:
    wanted = version()
    tag = f"v{wanted}"
    if released(tag):
        print(f"{tag} is already released")
        return 0
    text = notes((ROOT / "CHANGELOG.md").read_text("utf-8"), wanted)
    if not text:
        print(f"CHANGELOG.md has no section for {wanted}", file=sys.stderr)
        return 1
    # Name a commit only for a new tag: GitHub answered 403 when one was named for v0.1.1, whose
    # workflow files differ from main's.
    where = ["--verify-tag"] if tagged(tag) else ["--target", version_commit()]
    subprocess.run(["gh", "release", "create", tag, *where,
                    "--title", tag, "--notes-file", "-"], check=True, input=text, encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
