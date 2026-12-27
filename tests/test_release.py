import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import release  # noqa: E402
from release import notes, version  # noqa: E402

CHANGELOG = """# Changelog

## Unreleased
- Not out yet.

## 0.2.0 (2027-01-10)
- New pages.

## 0.1.0 (2026-12-27)
First version.
"""


class ReleaseTests(unittest.TestCase):
    def test_takes_one_section(self):
        self.assertEqual(notes(CHANGELOG, "0.2.0"), "- New pages.")
        self.assertEqual(notes(CHANGELOG, "0.1.0"), "First version.")

    def test_missing_version(self):
        self.assertEqual(notes(CHANGELOG, "0.3.0"), "")
        self.assertEqual(notes(CHANGELOG, "0.1"), "")

    def test_current_version_has_notes(self):
        self.assertTrue(notes((ROOT / "CHANGELOG.md").read_text("utf-8"), version()))

    def test_leaves_a_release_alone(self):
        with mock.patch.object(release, "released", return_value=True), \
                mock.patch.object(release.subprocess, "run") as run:
            self.assertEqual(release.main(), 0)
        run.assert_not_called()

    def test_releases_from_the_commit_that_set_the_version(self):
        with mock.patch.object(release, "released", return_value=False), \
                mock.patch.object(release, "version_commit", return_value="abc123"), \
                mock.patch.object(release.subprocess, "run") as run:
            self.assertEqual(release.main(), 0)
        command = run.call_args.args[0]
        self.assertEqual(command[:4], ["gh", "release", "create", f"v{version()}"])
        self.assertEqual(command[command.index("--target") + 1], "abc123")

    def test_finds_the_version_commit(self):
        self.assertRegex(release.version_commit(), r"^[0-9a-f]{40}$")


if __name__ == "__main__":
    unittest.main()
