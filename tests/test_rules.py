import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

from check_change import problems, shipped  # noqa: E402


class RuleTests(unittest.TestCase):
    def test_good_change(self):
        self.assertEqual(problems(["feat(map): show buses", "docs: explain releases"],
                                  ["web/src/map/stopMap.js", "CHANGELOG.md"]), [])
        self.assertEqual(problems(["ci: bump actions/checkout from 7 to 8"], [".github/workflows/ci.yml"]), [])

    def test_bad_subjects(self):
        for subject in ("updated stuff", "feat:no space", "Fix: capital", "feat: " + "x" * 100):
            with self.subTest(subject=subject):
                self.assertEqual(len(problems([subject], [])), 1)

    def test_app_change_needs_changelog(self):
        self.assertEqual(len(problems(["fix: times"], ["web/src/lib/engine.js"])), 1)
        self.assertEqual(problems(["docs: site"], ["web/README.md", "web/public/data/config.json"]), [])

    def test_a_new_library_needs_changelog_but_a_build_tool_does_not(self):
        self.assertEqual(len(problems(["build: bump maplibre-gl"], ["package.json"], libraries_changed=True)), 1)
        self.assertEqual(problems(["build: bump vite"], ["package.json"]), [])
        self.assertEqual(shipped('{"dependencies": {"a": "1"}, "devDependencies": {"b": "2"}}'), {"a": "1"})


if __name__ == "__main__":
    unittest.main()
