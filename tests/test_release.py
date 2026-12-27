import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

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


if __name__ == "__main__":
    unittest.main()
