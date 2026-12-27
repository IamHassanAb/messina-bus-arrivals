import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

from check_change import problems  # noqa: E402


class RuleTests(unittest.TestCase):
    def test_good_change(self):
        self.assertEqual(problems(["feat(map): show buses", "docs: explain releases"],
                                  ["site/map.js", "CHANGELOG.md"]), [])
        self.assertEqual(problems(["ci: bump actions/checkout from 7 to 8"], [".github/workflows/ci.yml"]), [])

    def test_bad_subjects(self):
        for subject in ("updated stuff", "feat:no space", "Fix: capital", "feat: " + "x" * 100):
            with self.subTest(subject=subject):
                self.assertEqual(len(problems([subject], [])), 1)

    def test_app_change_needs_changelog(self):
        self.assertEqual(len(problems(["fix: times"], ["site/engine.js"])), 1)
        self.assertEqual(problems(["docs: site"], ["site/README.md", "site/data/config.json"]), [])


if __name__ == "__main__":
    unittest.main()
