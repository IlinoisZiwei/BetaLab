"""Opt-in local browser regression. Reads real catalog; never uploads or computes.

BETALAB_PLAYGROUND_BROWSER=1 backend/.venv/bin/python -m unittest tests.compute.test_playground_browser -v
"""
import json
import os
from pathlib import Path
import re
import unittest


@unittest.skipUnless(os.getenv('BETALAB_PLAYGROUND_BROWSER') == '1', 'Requires local app and showcase account')
class PlaygroundBrowserTest(unittest.TestCase):
    def login(self, page, base, account):
        page.goto(base)
        page.get_by_role('button', name='Sign in', exact=True).first.click()
        page.get_by_label('Username', exact=True).fill(account['username'])
        page.get_by_label('Password', exact=True).fill(account['password'])
        page.get_by_role('button', name='Sign in', exact=True).last.click()
        page.get_by_role('button', name=re.compile('^Go Climbing')).last.wait_for()

    def open_gym(self, page, name):
        page.get_by_role('button', name=re.compile('^Go Climbing')).last.click()
        page.locator('.gym-card').filter(has_text=name).click()
        # Latest main offers a wall guide; keep these checks on the route list.
        all_routes = page.get_by_role('button', name='All routes', exact=True)
        if all_routes.count():
            all_routes.click()

    def test_playground_desktop_and_phone(self):
        from playwright.sync_api import sync_playwright, expect
        account = json.loads(Path(os.getenv('BETALAB_PLAYGROUND_ACCOUNT', 'demo/showcase.local.json')).read_text())['accounts'][0]
        output = Path('backend/compute/runs/ta-rehearsal/playground')
        output.mkdir(parents=True, exist_ok=True)
        base = os.getenv('BETALAB_REHEARSAL_URL', 'http://127.0.0.1:5173')
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            try:
                for width in (1280, 390):
                    with self.subTest(width=width):
                        context = browser.new_context(viewport={'width': width, 'height': 844}, has_touch=width == 390)
                        page = context.new_page()
                        errors = []
                        page.on('pageerror', lambda error: errors.append(str(error)))
                        self.login(page, base, account)
                        mutations = []
                        def guard(route):
                            if route.request.method not in ('GET', 'HEAD'):
                                mutations.append(route.request.url)
                                route.abort()
                            else:
                                route.continue_()
                        page.route('**/api/**', guard)
                        self.open_gym(page, 'Movement Fishtown')
                        page.locator('.route-open').filter(has_text='Blue · 7520').click()
                        entry = page.get_by_role('button', name=re.compile('^Try this climb'))
                        expect(entry).to_be_visible()
                        entry.click()
                        dialog = page.get_by_role('dialog', name='Find your way up.')
                        expect(dialog).to_be_visible()
                        phone = page.locator('.prototype-shell > .phone').bounding_box()
                        bounds = dialog.bounding_box()
                        for dimension in ('x', 'y', 'width', 'height'):
                            self.assertAlmostEqual(bounds[dimension], phone[dimension], delta=3)
                        self.assertGreater(bounds['height'], bounds['width'])
                        expect(dialog.locator('[data-hold]')).to_have_count(9)
                        image = dialog.locator('image')
                        self.assertTrue(image.get_attribute('href').endswith('IMG_7520_blue.jpg'))
                        expect(dialog.get_by_role('button', name='Left hand', exact=True)).to_be_in_viewport()
                        if width == 1280:
                            # Release visibly drops the foot, without detaching the hands.
                            foot = dialog.locator('[data-limb="leftFoot"] .climb-grip-halo')
                            initial_y = float(foot.get_attribute('cy'))
                            dialog.get_by_role('button', name='Left foot', exact=True).click()
                            dialog.get_by_role('button', name='Release left foot', exact=True).click()
                            page.wait_for_function('''y => Number(document.querySelector('[data-limb="leftFoot"] .climb-grip-halo').getAttribute('cy')) > y+100''', arg=initial_y)
                            expect(dialog.locator('[data-hold="3"] .is-gripped')).to_be_visible()
                            dialog.get_by_role('button', name='Reset', exact=False).click()
                        # Keyboard / tap alternative reaches the same solver as dragging.
                        dialog.get_by_role('button', name='Finish hold 9').press('Enter')
                        expect(dialog.locator('.climb-status')).to_contain_text('Too far', timeout=10000)
                        expect(dialog.locator('.climb-tools')).to_contain_text('0 moves')
                        dialog.get_by_role('button', name='Blue hold 4').press('Enter')
                        expect(dialog.locator('.climb-status')).to_contain_text('Left hand secured', timeout=10000)
                        expect(dialog.locator('.climb-tools')).to_contain_text('1 moves')
                        page.screenshot(path=str(output / f'playground-{width}.png'))
                        dialog.get_by_role('button', name='Undo', exact=False).click()
                        expect(dialog.locator('.climb-tools')).to_contain_text('0 moves')
                        # Real pointer drag on desktop and touch swipe on the phone viewport.
                        coords = dialog.locator('svg.climb-wall').evaluate('''svg => {
                          const start = svg.querySelector('[data-limb="leftHand"] circle');
                          const convert = (x,y) => {const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());return {x:p.x,y:p.y}};
                          return {start:convert(+start.getAttribute('cx'),+start.getAttribute('cy')),end:convert(425,537)};
                        }''')
                        start, end = coords['start'], coords['end']
                        if width == 390:
                            cdp = context.new_cdp_session(page)
                            cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [start]})
                            for i in range(1, 21):
                                cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': start['x']+(end['x']-start['x'])*i/20, 'y': start['y']+(end['y']-start['y'])*i/20}]})
                            cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                        else:
                            page.mouse.move(**start); page.mouse.down(); page.mouse.move(**end, steps=20); page.mouse.up()
                        expect(dialog.locator('.climb-status')).to_contain_text('Left hand secured', timeout=10000)
                        expect(dialog).to_be_visible()  # dragging must not trigger app swipe-back
                        dialog.get_by_role('button', name='Reset', exact=False).click()
                        expect(dialog.locator('.climb-tools')).to_contain_text('0 moves')
                        # The whole route is playable through the user-facing controls.
                        path = [('Left hand', 4), ('Right foot', 3), ('Right hand', 5), ('Left foot', 3),
                                ('Right hand', 6), ('Left hand', 7), ('Right foot', 5), ('Left foot', 6),
                                ('Right hand', 7), ('Left hand', 8), ('Right foot', 7), ('Left foot', 7),
                                ('Right hand', 8), ('Left hand', 9)]
                        for limb, hold in path:
                            dialog.get_by_role('button', name=limb, exact=True).click()
                            label = f'Finish hold {hold}' if hold == 9 else f'Blue hold {hold}'
                            hold_target = dialog.get_by_role('button', name=label, exact=True).locator('circle')
                            if width == 390:
                                hold_target.tap()
                            else:
                                hold_target.click()
                            text = 'Finish reached' if hold == 9 else limb+' secured'
                            expect(dialog.locator('.climb-status')).to_contain_text(text, timeout=10000)
                            # Measure the displayed joint angles, not internal game state.
                            angles = dialog.locator('.climb-person .climb-arm, .climb-person .climb-leg').evaluate_all('''limbs => limbs.map(limb => {
                              const [a,b,c] = [...limb.points];
                              const cosine = ((a.x-b.x)*(c.x-b.x)+(a.y-b.y)*(c.y-b.y))/(Math.hypot(a.x-b.x,a.y-b.y)*Math.hypot(c.x-b.x,c.y-b.y));
                              return Math.acos(Math.max(-1,Math.min(1,cosine)))*180/Math.PI;
                            })''')
                            for index, angle in enumerate(angles):
                                self.assertGreaterEqual(angle, (30 if index < 2 else 40) - 0.1)
                                self.assertLessEqual(angle, 170.1)
                        expect(dialog.get_by_role('heading', name='You found your beta!')).to_be_visible()
                        dialog.get_by_role('button', name='Climb again', exact=True).click()
                        page.keyboard.press('Escape')
                        expect(dialog).not_to_be_visible()
                        expect(entry).to_be_focused()
                        expect(page.get_by_role('button', name='Watch Community Beta', exact=True)).to_be_visible()
                        self.assertEqual(mutations, [])
                        self.assertEqual(errors, [])
                        context.close()
            finally:
                browser.close()

    def test_first_ten_walls_in_each_gym(self):
        from playwright.sync_api import sync_playwright, expect
        account = json.loads(Path(os.getenv('BETALAB_PLAYGROUND_ACCOUNT', 'demo/showcase.local.json')).read_text())['accounts'][0]
        base = os.getenv('BETALAB_REHEARSAL_URL', 'http://127.0.0.1:5173')
        output = Path('backend/compute/runs/ta-rehearsal/playground')
        output.mkdir(parents=True, exist_ok=True)
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            try:
                for width in (1280, 390):
                    context = browser.new_context(viewport={'width': width, 'height': 844}, has_touch=width == 390)
                    page = context.new_page()
                    self.login(page, base, account)
                    errors, mutations = [], []
                    page.on('pageerror', lambda error: errors.append(str(error)))
                    def guard(route):
                        if route.request.method not in ('GET', 'HEAD'):
                            mutations.append(route.request.url); route.abort()
                        else:
                            route.continue_()
                    page.route('**/api/**', guard)
                    for gym_id, gym_name in [('gym-a', 'Movement Fishtown'), ('gym-b', 'Gym B')]:
                        expected = page.request.get(base+f'/api/routes?gym_id={gym_id}&include_archived=true&limit=10').json()['items']
                        self.assertEqual(len(expected), 10)
                        self.open_gym(page, gym_name)
                        for index, route in enumerate(expected):
                            card = page.locator('.route-open').nth(index)
                            expect(card).to_contain_text(route['name'])
                            expect(card.locator('.gallery-play-badge')).to_have_text('Playground')
                            card.click()
                            wall_url = page.locator('.route-image').get_attribute('src')
                            page.get_by_role('button', name=re.compile('^Try this climb')).click()
                            dialog = page.get_by_role('dialog', name='Find your way up.')
                            expect(dialog.locator('.climb-eyebrow')).to_contain_text(gym_name.upper())
                            expect(dialog.locator('.climb-badge')).to_contain_text(route['name'])
                            expect(dialog.locator('.climb-wall')).to_have_attribute('data-route-id', route['id'])
                            expect(dialog.locator('image')).to_have_attribute('href', wall_url)
                            image_response = page.request.get(base+wall_url)
                            self.assertEqual(image_response.status, 200, route['id'])
                            self.assertTrue(image_response.headers['content-type'].startswith('image/'))
                            expect(dialog.locator('.climb-tools')).to_contain_text('0 moves')
                            expect(dialog.locator('[data-hold]')).not_to_have_count(0)
                            # Move onto a shared hold, then make a route-specific reach.
                            next_hold = {'demo-trial1': 10, 'demo-trial3': 5}.get(route['id'], 4)
                            for limb, hold in [('Right foot', 2), ('Left hand', next_hold)]:
                                dialog.get_by_role('button', name=limb, exact=True).click()
                                target = dialog.locator(f'[data-hold="{hold}"] > circle')
                                # Adjacent contact circles may overlap. Send real input to
                                # the visible hold center; the SVG picks the nearest hold.
                                point = target.evaluate('''circle => {
                                  const p = new DOMPoint(+circle.getAttribute('cx'), +circle.getAttribute('cy')).matrixTransform(circle.getScreenCTM());
                                  return {x: p.x, y: p.y};
                                }''')
                                page.touchscreen.tap(**point) if width == 390 else page.mouse.click(**point)
                                is_finish = dialog.locator(f'[data-hold="{hold}"]').get_attribute('aria-label').startswith('Finish')
                                expect(dialog.locator('.climb-status')).to_contain_text('Finish reached' if is_finish else limb+' secured', timeout=10000)
                            if index in (0, 3):
                                page.screenshot(path=str(output/f'{route["id"]}-{width}.png'))
                            dialog.get_by_role('button', name='Reset', exact=False).click()
                            expect(dialog.locator('.climb-tools')).to_contain_text('0 moves')
                            dialog.get_by_role('button', name='Close climbing playground').click()
                            page.get_by_role('button', name='Back', exact=True).click()
                        # The next card does not inherit another route's game configuration.
                        page.locator('.route-open').nth(10).click()
                        expect(page.get_by_role('button', name=re.compile('^Try this climb'))).to_have_count(0)
                    self.assertEqual(errors, [])
                    self.assertEqual(mutations, [])
                    context.close()
                    # Use a fresh context: previously decoded SVG images can be reused
                    # even when later requests are intercepted. Deny the first load.
                    context = browser.new_context(viewport={'width': width, 'height': 844}, has_touch=width == 390)
                    page = context.new_page()
                    self.login(page, base, account)
                    denied = []
                    def deny_wall(route):
                        denied.append(route.request.url)
                        route.fulfill(status=403, body='Forbidden')
                    page.route('**/api/demo-previews/route/demo-trial1/wall', deny_wall)
                    self.open_gym(page, 'Movement Fishtown')
                    page.locator('.route-open').nth(0).click()
                    page.get_by_role('button', name=re.compile('^Try this climb')).click()
                    expect(page.locator('.climb-image-error')).to_be_visible()
                    expect(page.get_by_role('button', name='Left hand', exact=True)).to_be_disabled()
                    self.assertTrue(denied)
                    context.close()
            finally:
                browser.close()
