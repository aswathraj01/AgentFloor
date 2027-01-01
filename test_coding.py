"""Offline integration checks. No live model or authentication required."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import time
import unittest

import coding

FAKE_SERVER = '''
import readiness, runpy, sys
from pathlib import Path
offline = Path(sys.argv[2]).parent/'offline'
def synthetic(path, body=None):
    if path == '/api/tags':
        if offline.exists():
            return {'models': []}
        return {'models':[{'name':'test'}]}
    return {'capabilities':['tools','completion']}
readiness.metadata = synthetic
runpy.run_path('server.py',run_name='__main__')
'''

FIXTURE = r'''#!/usr/bin/python3
import json, os, subprocess, sys, time
if 'sandbox' in sys.argv:
    assert sys.argv[-2:] == ['/usr/bin/touch','/work/probe']
    open('/work/probe','w').close()
    sys.exit()
if '--help' in sys.argv:
    print('--json --ephemeral --ignore-user-config --ignore-rules --sandbox --oss --local-provider --skip-git-repo-check')
    sys.exit()
assert sys.argv[1:6]==['-a','never','exec','--sandbox','workspace-write']
assert '--json' in sys.argv and '--oss' in sys.argv and sys.argv[-1]=='-'
assert 'OPENAI_API_KEY' not in os.environ and os.getcwd()=='/work'
assert not os.path.exists('/workspace') and sorted(os.listdir('/home'))==['codex','user']
text=sys.stdin.read().splitlines()[-1]
def emit(kind, **fields):
    print(json.dumps(dict(type=kind,**fields)),flush=True)
emit('turn.started')
emit('item.completed',item=dict(type='reasoning',text='PRIVATE_MARKER'))
emit('item.completed',item=dict(type='command_execution',command='PRIVATE_MARKER',exit_code=0))
if text=='wait':
    subprocess.Popen([sys.executable,'-c',"import time;time.sleep(1);open('orphan','w')"],start_new_session=True)
    emit('item.started',item=dict(type='command_execution'))
    time.sleep(60)
if text=='fail':
    emit('turn.failed')
    sys.exit()
if text=='invalid':
    open('PRIVATE_MARKER.py','w').write('def broken(')
elif text=='Build':
    os.mkdir('src')
    open('src/PRIVATE_MARKER.py','w').write('def add(x,y): return x+y')
elif text=='empty':
    os.mkdir('src')
else:
    open('result.txt','w').write(text)
emit('item.completed',item=dict(type='file_change',changes=[dict(path='PRIVATE_MARKER')]))
emit('turn.completed')
'''


class Coding(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.exe = self.root/'fixture'
        self.exe.write_text(FIXTURE)
        self.exe.chmod(0o700)
        self.lock = threading.Lock()
        coding.check(self.exe,'test',self.root)

    def start(self, task, key, limit=10):
        return coding.launch((self.exe,'test'),self.root,0,'Demo',task,key,self.lock,limit)

    def wait(self, condition):
        for _ in range(250):
            if condition():
                return
            time.sleep(.05)
        self.fail('condition not reached')

    def test_concurrent_and_cancel(self):
        one = self.start('wait','one')
        two = self.start('literal $(echo hello)','two')
        self.wait(lambda:len(one['events'])>=3 and two['status']=='Done')
        with self.lock:
            coding.stop(one,'Cancelled')
        self.wait(lambda:one['process'].poll() is not None)
        time.sleep(1.2)
        self.assertFalse((self.root/'one/orphan').exists())
        self.assertEqual((self.root/'two/result.txt').read_text(),'literal $(echo hello)')
        self.assertNotIn('PRIVATE_MARKER',str(two['events']))
        self.assertIn('1 file change',str(two['events']))

    def test_cli_success_is_insufficient(self):
        empty = self.start('empty','empty')
        bad = self.start('invalid','bad')
        self.wait(lambda:empty['status']=='Failed' and bad['status']=='Failed')
        self.assertEqual(empty['inspection']['files'],0)
        self.assertEqual(bad['inspection']['invalid'],1)
        self.assertNotIn('PRIVATE_MARKER',str(bad['events']))

    def test_timeout_and_failure(self):
        one = self.start('wait','one',1)
        two = self.start('fail','two')
        self.wait(lambda:one['status']=='Timed out' and two['status']=='Failed')

    def test_failed_probe(self):
        self.exe.write_text(FIXTURE.replace("open('/work/probe','w').close()", 'sys.exit(1)'))
        with self.assertRaisesRegex(ValueError,'sandbox probe failed'):
            coding.check(self.exe,'test',self.root)

    def test_browser(self):
        from playwright.sync_api import sync_playwright
        server = subprocess.Popen([sys.executable,'-c', FAKE_SERVER,'--codex',str(self.root/'out'),
                                   str(self.exe),'test'],stdout=subprocess.PIPE)
        try:
            self.assertIn(b'Codex',server.stdout.readline())
            self.assertIn(b'127.0.0.1',server.stdout.readline())
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
                p=browser.new_page(reduced_motion='reduce')
                p.set_default_timeout(12000)
                p.goto('http://127.0.0.1:8741')
                p.select_option('#mode',index=1)
                p.wait_for_selector('text=Codex / Ollama')
                p.fill('#project','Example')
                p.fill('#task','wait')
                messages = []
                def respond(dialog):
                    messages.append(dialog.message)
                    if len(messages) == 1:
                        dialog.dismiss()
                    else:
                        dialog.accept()
                p.on('dialog',respond)
                p.evaluate("dispatch('Example',[{i:0,task:'wait'}])")
                self.assertEqual(len(messages), 1)
                self.assertFalse(list((self.root/'out').iterdir()))
                offline = self.root/'offline'
                offline.touch()
                self.assertFalse(p.evaluate("dispatch('Example',[{i:0,task:'wait'}])"))
                self.assertIn('Exact tag missing', messages[-1])
                self.assertEqual(p.input_value('#task'), 'wait')
                self.assertFalse(list((self.root/'out').iterdir()))
                offline.unlink()
                p.click('#assign button')
                p.wait_for_selector('text=Sandbox command started')
                self.assertIn('CLI timeout',p.inner_text('#work'))
                self.assertIn('ETA unknown',p.inner_text('#work'))
                p.locator('.desk').nth(1).click()
                p.fill('#project','Example')
                p.fill('#task','Build')
                p.click('#assign button')
                p.wait_for_selector('text=1 file change')
                p.wait_for_selector('#code:has-text("Python 1")')
                self.assertIn('Behavioral tests unverified',p.inner_text('#code'))
                self.assertNotIn('PRIVATE_MARKER',p.inner_text('body'))
                p.fill('#task','Do not overwrite')
                self.assertFalse(p.evaluate("dispatch('Example',[{i:1,task:'Do not overwrite'}])"))
                self.assertEqual(len(list((self.root/'out').iterdir())),2)
                p.click('#aris')
                p.fill('#ask input','What is that employee doing?')
                p.click('#ask button')
                p.wait_for_selector('#answer:has-text("Codex scratch")')
                self.assertIn('Python 1',p.inner_text('#answer'))
                p.click('#close')
                p.get_by_text('Verify & accept',exact=True).click()
                p.click('#pay')
                self.assertIn('Python 1',p.inner_text('#content'))
                p.click('#close')
                p.fill('#task','invalid')
                p.click('#assign button')
                p.wait_for_selector('#code:has-text("Invalid 1")')
                self.assertNotIn('Verify & accept',p.inner_text('#actions'))
                self.assertNotIn('PRIVATE_MARKER',p.inner_text('body'))
                self.assertIn('Syntax check failed',p.inner_text('#work'))
                p.click('#manage')
                self.assertIn('Kai · Failed',p.inner_text('#briefing'))
                p.locator('#briefing button').first.click()
                p.click('#aris')
                p.fill('#ask input','Any failures?')
                p.click('#ask button')
                p.wait_for_selector('#answer:has-text("Syntax check failed")')
                p.click('#close')
                p.get_by_text('Revise brief',exact=True).click()
                self.assertEqual(p.input_value('#task'),'invalid')
                p.fill('#task','Build')
                p.click('#assign button')
                p.get_by_text('Reject output',exact=True).click()
                self.assertIn('50%',p.inner_text('#work'))
                self.assertIn('120 pts',p.inner_text('#work'))
                p.locator('.desk').first.click()
                p.get_by_text('Cancel',exact=True).click()
                p.wait_for_selector('text=Example / Cancelled')
                p.route('**/state',lambda route:route.abort())
                p.wait_for_selector('#notice:has-text("Connection lost")')
                self.assertTrue(p.locator('#assign button').is_disabled())
                self.assertIn('Cancelled',p.inner_text('#work'))
                p.unroute('**/state')
                p.wait_for_selector('#notice:has-text("Codex / Ollama")')
                browser.close()
        finally:
            server.terminate()
            server.wait(timeout=5)
            server.stdout.close()


if __name__=='__main__':
    unittest.main()
