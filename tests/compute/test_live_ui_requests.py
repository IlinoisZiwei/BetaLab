"""Opt-in UI retry checks using intercepted responses; never starts a solver."""
import json
import os
from pathlib import Path
import re
import unittest


@unittest.skipUnless(os.getenv('BETALAB_TEST_LIVE_UI')=='1','Requires local showcase and a completed real task')
class LiveRequestBrowserTest(unittest.TestCase):
    def test_lost_response_reuses_key_but_deliberate_generation_does_not(self):
        from playwright.sync_api import sync_playwright, expect
        from backend.db.demo_accounts import Api
        account=json.loads(Path('demo/showcase.local.json').read_text())['accounts'][0]
        cases=json.loads(Path('demo/showcase-receipt.local.json').read_text())
        api=Api('http://127.0.0.1:8788','http://127.0.0.1:5173')
        api.login(account['username'],account['password'])
        task=next(t for t in api.call('GET','/api/tasks?limit=50')['items'] if t['state']=='succeeded')
        case=next(c for c in cases if c['video_id']==task['source_video_id'])
        keys=[]
        with sync_playwright() as p:
            browser=p.chromium.launch(headless=True)
            try:
                page=browser.new_page()
                page.goto('http://127.0.0.1:5173')
                page.get_by_role('button',name='Sign in',exact=True).first.click()
                page.get_by_label('Username',exact=True).fill(account['username'])
                page.get_by_label('Password',exact=True).fill(account['password'])
                page.get_by_role('button',name='Sign in',exact=True).last.click()
                def intercept(route):
                    keys.append(route.request.headers['idempotency-key'])
                    body={'error':{'message':'Simulated lost response'}} if len(keys)==1 else task
                    route.fulfill(status=503 if len(keys)==1 else 202,content_type='application/json',body=json.dumps(body))
                page.route('**/api/tasks/generate',intercept)
                def open_case():
                    page.get_by_role('button',name=re.compile(r'^Community(?: |$)')).click()
                    page.locator('.community-feed-card').filter(has_text=case['title']).click()
                    page.locator('#community-video-'+case['video_id']).get_by_role('button',name='Generate beta',exact=True).click()
                    dialog=page.get_by_role('dialog',name='Generate personal skeleton')
                    dialog.get_by_label('Height (cm)',exact=True).fill('165')
                    dialog.get_by_label('Arm span (cm)',exact=True).fill('168')
                    return dialog
                dialog=open_case()
                dialog.get_by_role('button',name='Generate my skeleton').click()
                expect(dialog.get_by_role('alert')).to_contain_text('Simulated lost response')
                dialog.get_by_role('button',name='Generate my skeleton').click()
                expect(dialog).to_have_count(0)
                dialog=open_case()
                dialog.get_by_role('button',name='Generate my skeleton').click()
                expect(dialog).to_have_count(0)
                self.assertEqual(len(keys),3)
                self.assertEqual(keys[0],keys[1])
                self.assertNotEqual(keys[1],keys[2])
            finally:
                browser.close()
