"""Explicit opt-in: submits a NEW full-video job and waits for real playback.

Requires a running API, worker, frontend, enabled registry and local showcase.
Use BETALAB_LIVE_CASE_INDEX=0/1/2 for Trial1/Corner Study/Trial3.
"""
import json
import os
from pathlib import Path
import re
import time
import unittest


@unittest.skipUnless(os.getenv('BETALAB_TEST_LIVE_BROWSER')=='1','Runs an actual long scientific job')
class LiveGenerationBrowserTest(unittest.TestCase):
    def test_generate_and_reopen(self):
        from playwright.sync_api import sync_playwright, expect
        root=Path(__file__).resolve().parents[2]
        account=json.loads((root/'demo/showcase.local.json').read_text())['accounts'][0]
        cases=json.loads((root/'demo/showcase-receipt.local.json').read_text())
        case=cases[int(os.getenv('BETALAB_LIVE_CASE_INDEX','0'))]
        base=os.getenv('BETALAB_BROWSER_URL','http://127.0.0.1:5173')
        output=root/'backend/compute/runs/live-check';output.mkdir(parents=True,exist_ok=True)
        with sync_playwright() as p:
            browser=p.chromium.launch(headless=True)
            try:
                page=browser.new_page(viewport={'width':1440,'height':1100})
                page.goto(base)
                page.get_by_role('button',name='Sign in',exact=True).first.click()
                page.get_by_label('Username',exact=True).fill(account['username'])
                page.get_by_label('Password',exact=True).fill(account['password'])
                page.get_by_role('button',name='Sign in',exact=True).last.click()
                page.get_by_role('button',name=re.compile(r'^Community(?: |$)')).click()
                page.locator('.community-feed-card').filter(has_text=case['title']).click()
                page.locator('#community-video-'+case['video_id']).get_by_role('button',name='Generate beta',exact=True).click()
                dialog=page.get_by_role('dialog',name='Generate personal skeleton')
                dialog.get_by_label('Height (cm)',exact=True).fill('165')
                dialog.get_by_label('Arm span (cm)',exact=True).fill('168')
                with page.expect_response(lambda r:'/api/tasks/generate' in r.url and r.request.method=='POST') as response:
                    dialog.get_by_role('button',name='Generate my skeleton').click()
                self.assertEqual(response.value.status,202)
                task=response.value.json();self.assertFalse(task['is_mock'])
                deadline=time.monotonic()+float(os.getenv('BETALAB_LIVE_TEST_TIMEOUT','14400'))
                while task['state'] in ('queued','running') and time.monotonic()<deadline:
                    page.wait_for_timeout(2000)
                    task=page.request.get(base+'/api/tasks/'+task['id']).json()
                self.assertEqual(task['state'],'succeeded',task.get('error'))
                self.assertEqual(task['result']['target_body']['arm_span_cm'],168)
                self.assertEqual(task['result']['algorithm_version'],'prepared-body-v1')
                expect(page.get_by_test_id('main-task-state')).to_have_text('Completed',timeout=20000)
                video=page.get_by_label('Personal skeleton video',exact=True)
                video.evaluate('(v)=>v.play()')
                page.wait_for_function("()=>document.querySelector('video[aria-label=\"Personal skeleton video\"]').currentTime>1")
                video.evaluate('(v)=>v.pause()')
                page.screenshot(path=str(output/(case['route_id']+'-browser.png')))
                (output/(case['route_id']+'-browser.json')).write_text(json.dumps(task,indent=2))
                page.reload()
                page.get_by_role('button',name=re.compile(r'^My Page(?: |$)')).click()
                page.get_by_role('button',name='My Skeletons',exact=True).click()
                expect(page.get_by_role('button',name=re.compile('Personal skeleton · Completed')).first).to_be_visible()
            finally:
                browser.close()
