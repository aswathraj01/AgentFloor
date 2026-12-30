"""Run with python3 test.py on Linux with Chromium and Python Playwright."""
import os
import pathlib, subprocess, sys, tempfile, shutil
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
    out=pathlib.Path(temp)/'generated'
    server=subprocess.Popen([sys.executable,'server.py','--output',str(out)],stdout=subprocess.PIPE)
    try:
        assert server.stdout.readline()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
        p=browser.new_page(reduced_motion='reduce',viewport={'width':1440,'height':1000})
        p.on('dialog',lambda d:d.accept('Retry checks') if d.type=='prompt' else d.accept())
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto('http://127.0.0.1:8741')
        p.wait_for_timeout(3300)
        def shot(name):
            if '--shots' in sys.argv:
                p.screenshot(path=name+'.png',full_page=True)
        shot('office')
        p.click('#game')
        assert 'Ivy' in p.inner_text('#profile')
        shot('studio')
        p.click('#aris');p.fill('#ask input','What is that employee doing?');p.click('#ask button')
        p.wait_for_selector('#answer:has-text("Ivy")')
        p.fill('#ask input','Create a prototype');p.click('#route')
        assert p.input_value('#goal')=='Create a prototype'
        p.click('#close')
        p.click('#manage')
        p.fill('#title','Breeze')
        p.fill('#goal','Prototype')
        p.click('#plan button')
        p.click('#proposal button')
        assert p.inner_text('#board').count('Breeze')==4
        p.get_by_text('Pause',exact=True).click()
        p.reload()
        p.click('#game')
        assert 'Resume' in p.inner_text('#actions')
        for _ in range(2):p.get_by_text('Cancel',exact=True).click()
        p.evaluate('for(let n=0;n<25;n++)tick()')
        p.get_by_text('Reject & rework').click()
        assert p.evaluate('state.ledger.length')==0
        p.evaluate('for(let n=0;n<25;n++)tick()')
        p.get_by_text('Accept +30').click()
        p.click('#pay')
        assert 'Ivy　130' in p.inner_text('#content')
        p.click('#close')
        assert '50%' in p.inner_text('#work'),p.inner_text('#work')
        p.locator('.desk').last.click()
        p.click('#hr');p.get_by_text('Retire',exact=True).click()
        p.reload();p.click('#game');p.locator('.desk').last.click()
        assert 'Vacant' in p.inner_text('#profile')
        p.click('#hr')
        for i,v in enumerate(['Sky','Artist','Curious painter']):p.locator('#content input').nth(i).fill(v)
        p.click('#content form button')
        assert 'Sky' in p.inner_text('#profile')
        p.click('#specialist')
        p.evaluate('for(let n=0;n<25;n++)tick()')
        assert 'Accept' not in p.inner_text('#actions')
        p.get_by_text('Remediate & retest').click()
        assert 'Retested' in p.inner_text('#work')
        p.get_by_text('Accept +20').click()
        p.click('#game')
        p.select_option('#mode',index=1)
        p.wait_for_selector('text=Real file')
        for desk in [0,1]:
            p.locator('.desk').nth(desk).click()
            p.fill('#project','Breeze')
            p.fill('#task','Build')
            p.click('#assign button')
            p.wait_for_selector('#actions button')
        p.get_by_text('Cancel',exact=True).click()
        p.wait_for_selector('text=Breeze / Cancelled')
        p.locator('.desk').first.click()
        p.wait_for_selector('text=Verify & accept')
        assert len(list(out.rglob('*.md')))==1 and not list(out.rglob('*.js'))
        assert not errors,errors
        print('Passed')
    finally:
        server.terminate()
        server.wait()
