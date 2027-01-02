# python3 browser_test.py [screenshot directory] (requires Playwright and Chromium)
from pathlib import Path
import re
import shutil
import sys
from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
URL = (HERE / 'index.html').as_uri()
ENGINE = (HERE / '../../../src/engine.js').read_text()
NAMES = re.compile(r'\b(mila|bramble|zest|indigo|coco|clem|kiki|gigi|pip|strawberry|lemon|blueberry|coconut|orange|kiwi|grapes?|dragon ?fruit|watermelon)\b', re.I)


def run(browser, shots):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                            is_mobile=True, has_touch=True)
    errors, outside = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda request: outside.append(request.url) if not request.url.startswith('file:') else None)
    page.clock.install()

    def visible_art():
        assert page.evaluate("""async () => {
            const visible = [...document.images].filter(img => img.getClientRects().length);
            await Promise.all(visible.map(img => img.decode()));
            return visible.length > 0;
        }""")
        assert not NAMES.search(page.locator('body').inner_text())
        assert not any(NAMES.search(alt) for alt in page.locator('img').evaluate_all('(images) => images.map(img => img.alt)'))

    def shot(name):
        if shots:
            page.evaluate('document.fonts.ready')
            page.screenshot(path=shots / (name + '.png'), animations='disabled')

    page.goto(URL)
    assert page.locator('#fallback').is_visible()
    page.goto(URL + '#d367-45-2')
    assert page.locator('#fallback').is_visible()

    def play(code, title, screenshot=None):
        page.goto(URL + code)
        expect(page.locator('#puzzle')).to_have_text(title)
        expect(page.locator('#playing')).to_be_visible()
        assert page.locator('#play').get_attribute('href') == 'juicebarrush://beat' + code
        board = page.locator('#crates button')
        n = int(code.split('-')[0].lstrip('#d')) - 1
        place = n % 220 if code.startswith('#d') else n // 10
        expect(page.locator('#place')).to_have_attribute('src', f'art/places/{place}.webp')
        assert '24 spaces free' in page.locator('#belt').aria_snapshot()
        # Every button sits above the belt's words.
        assert page.evaluate("""() => {
            const belt = document.getElementById('spaces').getBoundingClientRect().top;
            return [...document.querySelectorAll('#crates button')].every(b => b.getBoundingClientRect().bottom <= belt);
        }""")
        moves = page.evaluate('() => {' + ENGINE + 'return solve(challenge.level, round.state);}')
        assert moves, code
        visible_art()
        if screenshot == 'level1001':
            expect(board.first).to_have_accessible_name(re.compile(r'^symbol 7, Flips to symbol 5'))
            assert 'Any one kind' in page.locator('#glasses').inner_html()
            shot(screenshot)
            board.nth(1).tap()
            expect(board.first).to_have_accessible_name(re.compile(r'^symbol 5, Flips to symbol 7'))
            page.locator('#restart').tap()
        for index, c in enumerate(moves):
            box = board.nth(c).bounding_box()
            assert box['height'] >= 44 and box['width'] >= 44, box
            before = page.evaluate('round.state.ci.slice()')
            page.touchscreen.tap(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
            assert page.evaluate('round.state.ci.slice()') != before, (code, c)
            if index == 0 and screenshot == 'play':
                page.clock.run_for(425)
                assert page.evaluate('round.state.belt.some(Boolean)')
                assert '18 spaces free' in page.locator('#belt').aria_snapshot()
            for _ in range(5):
                if page.evaluate('rules.settled(round.state)'):
                    break
                if screenshot == 'play':
                    for _ in range(16):
                        if page.evaluate('round.state.belt.some(Boolean) && round.state.rest.some(Boolean)'):
                            visible_art()
                            shot(screenshot)
                            screenshot = None
                            break
                        page.clock.run_for(110)
                page.clock.run_for(1700)
            assert page.evaluate('rules.settled(round.state)'), code
        page.clock.run_for(1000)  # the last glass flies off first
        assert page.locator('#scores').is_visible(), code
        assert page.locator('#your-stars').get_attribute('aria-label') == '3 of 3 stars'
        assert re.fullmatch(r'\d+:\d{2}', page.locator('#your-time').inner_text())
        assert page.get_by_role('link', name='Play it in the game').is_visible()
        assert page.get_by_text('The game is still being tested').is_visible()
        assert page.locator('#finish #play').bounding_box()['height'] >= 50
        visible_art()

    play('#5-60-3', 'Level 5', 'play')
    assert page.locator('#verdict').inner_text() == 'You beat them!'
    assert page.locator('#friend-time').inner_text() == '1:00'
    assert page.locator('#splash').is_visible()
    shot('win')
    page.locator('#retry').tap()
    assert page.locator('#clock').inner_text() == '0:00'
    page.locator('#crates button').first.tap()
    page.clock.run_for(2000)
    page.clock.fast_forward(600000)  # ten minutes on the phone
    page.clock.run_for(1000)
    assert page.locator('#clock').inner_text() == '0:03'
    for level in [13, 21, 31, 51, 101, 501, 601, 701, 801, 901, 1001]:
        play(f'#{level}-1-3', f'Level {level}', 'level1001' if level == 1001 else None)
        assert page.locator('#verdict').inner_text() == 'Your friend wins this one'
        assert not page.locator('#splash').is_visible()
    page.set_viewport_size({'width': 375, 'height': 667})
    page.goto(URL + '#801-60-3')
    expect(page.locator('#puzzle')).to_have_text('Level 801')
    testing = page.locator('.testing').bounding_box()
    assert testing['y'] + testing['height'] <= 667
    assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
    visible_art()
    shot('small')
    play('#d1-45-2', 'Daily special')
    assert page.locator('#verdict').inner_text() == 'You beat them!'
    assert not errors, errors
    assert not outside, outside
    print('Challenge browser test passed (13 links, 390×844 and 375×667).')


if __name__ == '__main__':
    shots = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        run(p.chromium.launch(channel='chrome') if shutil.which('google-chrome') else p.chromium.launch(), shots)
