"""Chromium end-to-end spatial checks. Run on a WebGL2-capable host."""
import os
import subprocess
import sys
from playwright.sync_api import sync_playwright

server = subprocess.Popen([sys.executable, 'server.py'],stdout=subprocess.PIPE)
try:
    assert server.stdout.readline()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
        page = browser.new_page(viewport={'width':1440,'height':1000})
        errors = []
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto('http://127.0.0.1:8741')
        page.wait_for_selector('#floor.spatial canvas')
        def wait_for(condition):
            for _ in range(100):
                if page.evaluate(condition):return
                page.wait_for_timeout(80)
            raise AssertionError(condition)
        assert page.evaluate("!!document.querySelector('canvas').getContext('webgl2')")
        page.wait_for_timeout(1800)
        if '--shots' in sys.argv:
            page.screenshot(path='office.png',full_page=True)
        page.keyboard.down('s')
        wait_for('office3D.position[1] > .5')
        page.keyboard.up('s')
        page.keyboard.press('Enter')
        assert 'Remy' in page.inner_text('#profile'),page.inner_text('#profile')
        page.click('#game')
        page.click('#right')
        wait_for('office3D.angle>.3')
        if '--shots' in sys.argv:
            page.screenshot(path='studio.png',full_page=True)
        page.click('#homeView')
        page.locator('.desk').nth(1).click()
        assert 'Dex' in page.inner_text('#profile')
        wait_for('office3D.position[0]>.5')
        rect=page.locator('canvas').bounding_box()
        page.mouse.click(rect['x']+.3*rect['width'],rect['y']+.62*rect['height'])
        page.wait_for_selector('#profile:has-text("Luna")')
        page.set_viewport_size({'width':390,'height':844})
        page.wait_for_timeout(500)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert all(page.locator('.desk').nth(i).is_visible() for i in range(4))
        page.evaluate("document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()")
        page.wait_for_selector('#floor:not(.spatial)')
        page.locator('.desk').nth(3).click()
        assert 'Juno' in page.inner_text('#profile')
        assert not errors,errors
        browser.close()
        print('3D scene, movement, controls, picking, phone viewport and fallback passed')
finally:
    server.terminate()
    server.wait()
