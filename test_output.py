"""Local scratch fixtures only. No generated programs are run."""
from pathlib import Path
import tempfile
import unittest
from coding import review


class OutputTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def test_no_deliverables(self):
        (self.root/'empty').mkdir()
        (self.root/'zero').touch()
        (self.root/'.hidden').write_text('secret')
        (self.root/'link').symlink_to('.hidden')
        (self.root/'cycle').symlink_to('.')
        (self.root/'node_modules').mkdir()
        (self.root/'node_modules'/'module.js').write_text('ignore')
        self.assertFalse(review(self.root)[0])

    def test_nested_source_is_never_executed(self):
        child = self.root/'nested'
        child.mkdir()
        (child/'private_marker.py').write_text("raise RuntimeError('private_marker')")
        (child/'data.json').write_text('{"a":1}')
        (child/'readme.md').write_text('hello')
        ok, report, message = review(self.root)
        self.assertTrue(ok)
        self.assertEqual((report['files'],report['python'],report['json']), (3,1,1))
        self.assertNotIn('private_marker', str(report)+message)

    def test_bad_syntax(self):
        (self.root/'a.py').write_text('def invalid(')
        (self.root/'b.json').write_text('NaN')
        ok, report, _ = review(self.root)
        self.assertFalse(ok)
        self.assertEqual(report['invalid'],2)

    def test_limits_fail_closed(self):
        (self.root/'big.py').write_bytes(b'x' * 262145)
        self.assertEqual(review(self.root)[:2], (False,None))


if __name__ == '__main__':
    unittest.main()
