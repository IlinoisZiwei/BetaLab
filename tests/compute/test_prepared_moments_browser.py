"""Seek every derived moment on three real saved videos; never start a solver."""
import json
import os
from pathlib import Path
import re
import unittest


@unittest.skipUnless(os.getenv('BETALAB_MOMENTS_BROWSER') == '1', 'Requires local three-case diagnostics/API/Vite')
class PreparedMomentsBrowserTest(unittest.TestCase):
    def test_real_moments_seek_repeat_switch_and_reopen_on_desktop_and_mobile(self):
        from playwright.sync_api import sync_playwright, expect
        root = Path(__file__).resolve().parents[2]
        account = json.loads((root/'demo/showcase.local.json').read_text())['accounts'][0]
        cases = json.loads((root/'demo/showcase-receipt.local.json').read_text())
        output = root/'backend/compute/runs/moments-check'
        output.mkdir(parents=True, exist_ok=True)
        base = os.getenv('BETALAB_BROWSER_URL', 'http://127.0.0.1:5173')
        receipt = []
        with sync_playwright() as p:
            browser = p.chromium.launch()
            try:
                for width, height in ((1440, 1100), (390, 844)):
                    with self.subTest(width=width):
                        context = browser.new_context(viewport=dict(width=width, height=height))
                        page = context.new_page()
                        page.goto(base)
                        page.get_by_role('button', name='Sign in', exact=True).first.click()
                        page.get_by_label('Username', exact=True).fill(account['username'])
                        page.get_by_label('Password', exact=True).fill(account['password'])
                        page.get_by_role('button', name='Sign in', exact=True).last.click()
                        page.get_by_role('button', name=re.compile(r'^My Page(?: |$)')).click()
                        page.get_by_role('button', name='My Skeletons', exact=True).click()
                        tasks = page.request.get(base+'/api/tasks?limit=50').json()['items']
                        for case in cases:
                            task = next(t for t in tasks if t['source_video_id'] == case['video_id'] and t['state'] == 'succeeded')
                            result = task['result']; moments = result['moments']
                            self.assertTrue(moments); self.assertFalse(result['is_mock'])
                            self.assertEqual(result['suggestions'], [])
                            self.assertEqual(result['technique_status'], 'not_requested')
                            report = page.request.get(base+f'/api/tasks/{task["id"]}/artifacts/moments').json()
                            self.assertEqual(report['moments'], moments)
                            page.get_by_role('button', name=re.compile('Personal skeleton · Completed')).filter(has_text=case['title']).click()
                            player = page.get_by_label('Personal skeleton video', exact=True)
                            expect(player).to_have_attribute('src', f'/api/tasks/{task["id"]}/artifacts/video')
                            categories = page.get_by_label('Result categories', exact=True)
                            expect(categories.get_by_label('Technique results', exact=True).locator('article')).to_have_count(0)
                            expect(categories.get_by_label('Diagnostic issues', exact=True).locator('button[data-moment]')).to_have_count(len(moments))
                            player.evaluate('(v)=>{let src=v.src;v.pause();v.removeAttribute("src");v.load();v.preload="none";v.src=src}')

                            def jump(moment):
                                categories.locator('[data-moment="'+moment['id']+'"]').click()
                                page.wait_for_function('''seconds => {
                                  const v=document.querySelector('video[aria-label="Personal skeleton video"]');
                                  return v && !v.seeking && v.readyState>=2 && v.paused && Math.abs(v.currentTime-seconds)<.001;
                                }''', arg=moment['at_seconds'], timeout=15000)

                            for moment in moments: jump(moment)
                            repeated = next(m for m in moments if m['at_seconds'] > 1)
                            player.evaluate('(v)=>{v.currentTime=0}')
                            jump(repeated)
                            categories.get_by_text('Example suggestions · illustration only', exact=True).click()
                            expect(categories.locator('.result-examples button,.result-examples a')).to_have_count(0)
                            self.assertTrue(page.evaluate('document.documentElement.scrollWidth<=window.innerWidth'))
                            categories.locator('[data-moment="'+repeated['id']+'"]').scroll_into_view_if_needed()
                            page.screenshot(path=str(output/f'{case["route_id"]}-{width}.png'))
                            page.reload()
                            page.get_by_role('button', name=re.compile(r'^My Page(?: |$)')).click()
                            page.get_by_role('button', name='My Skeletons', exact=True).click()
                            page.get_by_role('button', name=re.compile('Personal skeleton · Completed')).filter(has_text=case['title']).click()
                            jump(repeated)
                            receipt.append(dict(case=case['title'], task_id=task['id'], width=width,
                                moments_checked=len(moments), repeated_seek=True, refresh_reopen=True,
                                native_timeline=True, technique_comparison=False, solver_rerun=False))
                        context.close()
            finally:
                browser.close()
        (output/'browser-acceptance.json').write_text(json.dumps(receipt, indent=2)+'\n')
