"""Exercise worker events with an isolated fake CLI. No provider or browser."""
from pathlib import Path
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

import coding
from test_coding import FIXTURE


EXTRA = """
if text=='broken':
    print('PRIVATE_MARKER',flush=True)
    sys.exit()
if text=='incomplete':
    sys.exit()
if text=='nonzero':
    sys.exit(17)
if text=='recovery':
    emit('item.completed',item=dict(type='command_execution',exit_code=1,command='PRIVATE_MARKER'))
    for _ in range(45):
        emit('item.completed',item=dict(type='command_execution',exit_code=0))
"""


class Lifecycle(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.cli = self.root/'offline'
        self.cli.write_text(FIXTURE.replace("if text=='wait':", EXTRA+"if text=='wait':"))
        self.cli.chmod(0o700)
        self.lock = threading.Lock()

    def start(self, task, seconds=8):
        return coding.launch((self.cli,'fixture'), self.root, 0, 'Example', task,
                             task, self.lock, seconds)

    def finished(self, job):
        until = time.monotonic() + 10
        while time.monotonic() < until:
            with self.lock:
                if job['status'] != 'Running':
                    break
            time.sleep(.02)
        self.assertNotEqual(job['status'], 'Running')
        self.assertEqual(job['end'], job['lastActivity'])
        self.assertEqual(job['end'], job['events'][-1]['timestamp'])
        self.assertGreaterEqual(job['end'], job['started'])
        self.assertNotIn('PRIVATE_MARKER', str(job['events']))

    def test_completed_with_command_retry(self):
        job = self.start('recovery')
        self.finished(job)
        self.assertEqual(job['phase'], 'Awaiting review')
        self.assertEqual(job['deadline'] - job['started'], 8000)
        self.assertEqual(job['commands'], 47)
        self.assertEqual(job['nonzeroExits'], 1)
        self.assertEqual(len(job['events']), 40)
        self.assertIsNone(job['failure'])

    def test_sanitized_diagnostics(self):
        for brief, diagnostic in [('nonzero','code 17'), ('broken','Invalid or oversized'),
                                  ('incomplete','without confirming'), ('fail','failed turn')]:
            with self.subTest(brief=brief):
                job = self.start(brief)
                self.finished(job)
                self.assertEqual(job['phase'], 'Failed')
                self.assertIn(diagnostic, job['failure'])
                self.assertNotIn('PRIVATE_MARKER', job['failure'])

    def test_cancel_during_review(self):
        entered = threading.Event()
        release = threading.Event()
        def pause_review(folder):
            entered.set()
            release.wait(5)
            return True, {'files':1}, 'late review'
        with patch.object(coding, 'review', pause_review):
            job = self.start('inspect')
            self.assertTrue(entered.wait(5))
            with self.lock, patch.object(coding.os, 'killpg') as kill:
                self.assertEqual(job['phase'], 'Checking output')
                coding.stop(job,'Cancelled')
                coding.stop(job,'Timed out')
                kill.assert_not_called()
            release.set()
            self.finished(job)
            self.assertEqual(job['status'], 'Cancelled')
            self.assertNotIn('inspection',job)

    def test_timeout(self):
        job = self.start('wait',1)
        self.finished(job)
        self.assertEqual(job['phase'], 'Timed out')
        self.assertIn('time limit', job['failure'])


if __name__ == '__main__':
    unittest.main()
