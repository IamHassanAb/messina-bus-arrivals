"""Tags and publishes a GitHub release when package.json names a version that has no tag.

Run by the deploy workflow after the tests pass on main. The notes are that version's section of
CHANGELOG.md.
"""
from __future__ import annotations

import json
import os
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


def main() -> int:
    wanted = version()
    tag = f"v{wanted}"
    tagged = subprocess.run(["git", "ls-remote", "--tags", "origin", f"refs/tags/{tag}"],
                            check=True, capture_output=True, encoding="utf-8").stdout
    if tagged.strip():
        print(f"{tag} is already released")
        return 0
    text = notes((ROOT / "CHANGELOG.md").read_text("utf-8"), wanted)
    if not text:
        print(f"CHANGELOG.md has no section for {wanted}", file=sys.stderr)
        return 1
    subprocess.run(["gh", "release", "create", tag, "--target", os.environ["GITHUB_SHA"],
                    "--title", tag, "--notes-file", "-"], check=True, input=text, encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
