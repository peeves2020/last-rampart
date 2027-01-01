"""Opens the finished game in a phone-sized browser and checks that it works.
  python3 tests/page.py                 build a preview of the current source and check that
  python3 tests/page.py some/page.html  check that page
Needs Python Playwright with Chromium (pip install playwright, then playwright install chromium)."""
import json, pathlib, re, subprocess, sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
if len(sys.argv) > 1:
    page_file = pathlib.Path(sys.argv[1]).resolve()
else:
    subprocess.run([sys.executable, str(ROOT / 'game/release.py'), '--preview'], check=True)
    page_file = ROOT / 'build/index.html'
version = re.search(r'const VERSION = (\d+)', page_file.read_text(encoding='utf-8')).group(1)

# a stand-in for the Android app: "native" storage that outlives localStorage, and a record of calls
HOST = """window.CALLS=[];window.LRHost={save:j=>sessionStorage.setItem('native',j),load:()=>sessionStorage.getItem('native')||'',
ready:v=>CALLS.push('ready '+v),reload:()=>CALLS.push('reload'),openAppPage:()=>CALLS.push('app page')}"""

def ok(good, what):
    if not good:
        sys.exit('FAILED: ' + what)
    print('ok ', what)

errors = []  # anything the page itself reports as broken

# the whole state of the board, as text, to compare before and after
BOARD = """JSON.stringify([LR.L.n, LR.par, LR.S.pu, LR.s], (k, v) => ArrayBuffer.isView(v) ? Array.from(v) : v)"""
# rewrites the board: [row, column, type, number] for every block
SET = """a => { const s = LR.s; s.T.fill(0); s.H.fill(0); s.M.fill(0); s.q.length = 0; s.left = 0;
  for (const [r, c, t, h] of a) { const i = r * s.W + c; s.T[i] = t; s.H[i] = s.M[i] = h; if (E.isBrick(t)) s.left++; } }"""
# counts the cells where the drawn arms of a diagonal laser differ from the cells that the rules damage
ARMS = """() => { const s = LR.s; let bad = 0; for (let i = s.TOP * s.W; i < s.N; i++) { const want = new Set(E.diagCells(s, i)), got = new Set();
  for (const l of LR.arms(i)) for (let k = 1; k < l.length; k++) { const [x0, y0] = l[k - 1], [x1, y1] = l[k], m = Math.round(Math.abs(y1 - y0) * 4);
    for (let q = 0; q <= m; q++) { const y = y0 + (y1 - y0) * q / m, x = x0 + (x1 - x0) * q / m; if (Math.abs(y % 1 - .5) < 1e-6) { const j = Math.floor(y) * s.W + Math.floor(x); if (j != i) got.add(j); } } }
  if (want.size != got.size || [...want].some(v => !got.has(v))) bad++; } return bad; }"""


def ready(page):
    page.wait_for_function("LR.mode == 'aim'")


def begin(page, n):
    page.evaluate(f'LR.S.proved[{n}] ||= [0, 20]; LR.S.proved[{n + 1}] ||= [0, 20]; LR.start({n})')
    ready(page)


def boards(page):
    """A normal and a corridor level: sizes, pace, saving, resizing, the tray, winning and losing."""
    units = []
    for n, name in ((24, 'normal'), (25, 'corridor'), (30, 'hard corridor')):
        begin(page, n)
        g = page.evaluate('({...LR.geo(), k: LR.s.k})')
        units.append(g['unit'])
        ok(abs(g['cell'] * g['k'] - g['unit']) < 1e-6 and g['ox'] >= 0 and g['ox'] + g['cell'] * g['W'] <= g['vw'] and g['oy'] >= 0 and g['oy'] + g['cell'] * g['FLOOR'] < g['vh'], f'a {name} level ({g["W"]} columns) fits its field')
        ok({'normal': 'Level 24', 'corridor': 'Level 25 · Corridor', 'hard corridor': 'Level 30 · Hard corridor'}[name] == page.inner_text('#lv').replace('\n', ''), f'the top bar names a {name} level')
        ok(page.evaluate(ARMS) == 0, f'diagonal beams are drawn through exactly the blocks they damage ({name})')
    ok(max(units) == min(units), 'the field keeps its size from level to level')

    ok(page.evaluate('[0, 5, 10].every(t => LR.pace(t) == 1) && LR.pace(100) == 16 && LR.pace(20) < 2.3 && [...Array(600).keys()].every(i => { const a = LR.pace(i / 10), b = LR.pace(i / 10 + .1); return b >= a && b - a < (i < 250 ? .015 : .13); })'), 'the pace is level for ten seconds, then rises smoothly to at most five times')
    for n in (24, 25):
        begin(page, n)
        page.evaluate('LR.hurry = 1; LR.fire(1.3)')
        page.wait_for_timeout(300)
        a = page.evaluate('[LR.age, LR.vol.t]')
        page.wait_for_timeout(1200)
        b = page.evaluate('[LR.age, LR.vol.t, LR.s.k]')
        speed = (b[1] - a[1]) / (b[0] - a[0]) / 10 / b[2]
        ok(24 < speed < 26, f'balls fly at 25 normal squares a second (level {n}: {speed:.1f})')
        # the window changes shape in mid-throw; the path must not
        page.evaluate("window.PLAIN = (() => { const s = E.init(LR.L), v = E.volley(s, 1.3, s.balls, E.SIZES[LR.S.size]); while (E.tick(s, v)); E.endTurn(s, v); return s.H.join(); })(); LR.hurry = 8")
        for w, h in ((890, 960), (412, 420), (412, 860)):
            page.set_viewport_size(dict(width=w, height=h))
            page.wait_for_timeout(150)
        ready(page)
        ok(page.evaluate('LR.s.H.join() == PLAIN'), f'resizing in mid-throw changes nothing on the board (level {n})')
        for a in (1.9, .7):
            page.evaluate(f'LR.fire({a})')
            page.wait_for_function("LR.mode == 'aim' || LR.mode == 'over'")
        before = page.evaluate(BOARD)
        page.reload()
        page.wait_for_function('window.LR')
        page.click('#play')
        ready(page)
        ok(page.evaluate(BOARD) == before and page.evaluate('LR.s.shots') == 3, f'after three throws, level {n} comes back exactly as it was')
        page.evaluate('LR.hurry = 8')

    # a block keeps the look it started with, whatever its number, also after Earthquake and after a reload
    look = """i => { const q = LR.geo(), c = document.getElementById('cv'), d = c.width / q.vw, z = q.cell * d, p = c.getContext('2d').getImageData((q.ox + (i % q.W + .15) * q.cell) * d, (q.oy + ((i / q.W | 0) + .06) * q.cell) * d, z * .7, z * .24).data;
      const m = [0, 0, 0]; for (let k = 0; k < p.length; k++) if (k % 4 < 3) m[k % 4] += p[k] / p.length * 4; return m; }"""
    for n in (24, 25):
        begin(page, n)
        page.evaluate('LR.S.pu = [2, 2, 2, 2]')
        i = page.evaluate('LR.s.H.indexOf(Math.max(...LR.s.H))')
        def same(what):
            page.wait_for_timeout(400)
            now = page.evaluate(look, i)
            ok(max(abs(a - b) for a, b in zip(first, now)) < 12 and page.evaluate(f'LR.kind({i})') == kind, f'a block keeps its colour and creature {what} (level {n})')
        page.wait_for_timeout(400)
        first, kind = page.evaluate(look, i), page.evaluate(f'LR.kind({i})')
        # the strongest on the board now; in a normal level the dragons may still be on their way
        ok(kind == page.evaluate("Math.max(...[...LR.s.T].map((t, i) => t >= 1 && t <= 5 ? LR.kind(i) : 0))") and kind >= (4 if n % 5 == 0 else 2), f'the strongest block of level {n} is its strongest creature')
        page.click('#t-quake')
        page.wait_for_timeout(1500)
        same('after Earthquake')
        page.evaluate(f'E.damage(LR.s, {i}, LR.s.H[{i}] - 1)')
        same('when only 1 is left')
        # using a power-up saves the board without moving it
        page.click('#t-lasers')
        page.reload()
        page.wait_for_function('window.LR')
        page.click('#play')
        ready(page)
        ok(page.evaluate(f'LR.s.H[{i}]') == 1, f'the weakened block is still at 1 after a reload (level {n})')
        same('after saving and coming back')
        page.evaluate('LR.hurry = 8')

    # the tray in a corridor level
    begin(page, 25)
    page.evaluate('LR.S.pu = [2, 2, 2, 2]')
    hp = 'LR.s.H.reduce((a, b) => a + b, 0)'
    a = page.evaluate(hp)
    page.click('#t-quake')
    ok(.75 < page.evaluate(hp) / a < .85, 'Quake takes 20% off in a corridor level')
    a = page.evaluate('[E.lowest(LR.s), LR.s.left]')
    page.click('#t-line')
    b = page.evaluate('[E.lowest(LR.s), LR.s.left]')
    ok(b[0] < a[0] and b[1] < a[1], 'Line clears the lowest rank of a corridor level')
    count = '[...LR.s.T].filter(E.isLaser).length'
    a = page.evaluate(count)
    page.click('#t-lasers')
    ok(page.evaluate(count) == a + 3 and page.evaluate('LR.s.T.slice(0, LR.s.TOP * LR.s.W).every(t => !t)'), 'Lasers places three, and none in the open rows')
    n = page.evaluate('LR.s.balls')
    page.click('#t-balls')
    page.click('#t-guide')
    page.evaluate('LR.fire(1.1)')
    ok(page.evaluate('LR.vol.n') == -(-(-(-n * 3 // 2)) * 3 // 4) and page.evaluate('LR.S.pu') == [1, 1, 1, 1], 'Balls and Guide change the size of the throw, and each power-up is paid for once')
    page.wait_for_function("LR.mode != 'fly'")

    # outlines, and the two ways a level ends
    find = """want => { for (let a = .06; a < 3.08; a += .0005) { LR.aimAt(a); const m = LR.path.marks; if (m && m.hit.length == want.length && want.every(i => m.hit.includes(i))) return a; } return null; }"""
    begin(page, 24)
    page.evaluate(SET, [[7, 4, 1, 150], [7, 5, 4, 90]])
    ok(page.evaluate(find, [81, 82]) is not None, 'a square and a beast side by side can be struck together')
    for lv in (24, 25):
        begin(page, lv)
        w, rows = page.evaluate('[LR.s.W, LR.s.ROWS]')
        page.evaluate(SET, [[4, w // 2, 1, 3]])
        page.evaluate('LR.hurry = 8; LR.fire(Math.PI / 2)')
        page.click('#w1', timeout=20000)
        ok(page.evaluate(f'LR.S.stars[{lv}]') == 1 and page.evaluate('LR.L.n') == lv + 1, f'clearing level {lv} wins it and leads to the next')
        begin(page, lv)
        page.evaluate(SET, [[rows - 1, 0, 1, 900]])
        page.evaluate('LR.fire(1.2)')
        page.wait_for_selector('#l1')
        ok('breached' in page.inner_text('#card'), f'a block at the red line loses level {lv}')
    page.click('#l3')


# everything a finger can press on the screen in front, and what is wrong with it
PRESS = """min => { const A = document.getElementById('app'), W = innerWidth, H = innerHeight, out = [];
  const front = document.querySelector('.page:not([hidden])') || (document.getElementById('veil').hidden ? document.getElementById('home').hidden ? A : document.getElementById('home') : document.getElementById('card'));
  for (const b of front.querySelectorAll('button')) { const r = b.getBoundingClientRect(), n = b.id || b.textContent.trim(); if (!r.width || getComputedStyle(b).visibility == 'hidden' || front == A && b.closest('.screen,#veil')) continue;
    const rolls = b.closest('.body,.slab'), wall = !A.classList.contains('wide') && b.closest('#tray') ? document.getElementById('base') : b.closest('#ramp') ? document.querySelector('.floor') : null, low = wall ? wall.getBoundingClientRect().top : r.bottom;
    if (Math.min(r.width, low - r.top) < min - .5) out.push(n + ' is small'); if (r.left < -1 || r.right > W + 1 || !rolls && (r.top < -1 || r.bottom > H + 1)) out.push(n + ' is outside');
    const w = document.createTreeWalker(b, 4); for (let t; t = w.nextNode();) { const q = document.createRange(); q.selectNodeContents(t); for (const c of q.getClientRects()) if (c.width && (c.left < r.left - .5 || c.right > r.right + .5)) out.push(n + ' cuts its text'); } }
  if (front == A) for (const i of ['lv', 'goal']) if (document.getElementById(i).scrollWidth > document.getElementById('mid').clientWidth + 1) out.push(i + ' is cut'); return out; }"""


def screens(browser):
    """Every screen in windows of every shape, and what each control says and does."""
    log = "window.DOCS={};window.claude={use:async()=>({doc:k=>({set:async v=>{DOCS[k]=v}})})};"
    for w, h in ((412, 960), (390, 760), (412, 420), (360, 360), (300, 830), (440, 830), (890, 960), (960, 890), (890, 480), (300, 520)):
        page = browser.new_context(viewport=dict(width=w, height=h), reduced_motion='reduce').new_page()
        page.set_default_timeout(20000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.add_init_script(log)
        page.goto(page_file.as_uri())
        page.wait_for_function('window.LR')
        small, wrong = 48 if min(w, h - 200) >= 360 else 44, []
        look = lambda name: (page.wait_for_timeout(60), wrong.extend(f'{name}: {x}' for x in page.evaluate(PRESS, small)))
        page.evaluate('() => { const S = LR.S; S.lv = 1290; S.pu = [120, 3, 2, 0]; for (let i = 1; i < 1290; i++) S.stars[i] = 1 + i % 3; }')
        begin(page, 1290)
        page.evaluate('LR.s.balls = 1240; LR.s.shots = 126; LR.use(2)')
        look('hard corridor, extra balls on')
        ok(page.evaluate("(() => { const t = document.getElementById('toast'), g = LR.geo(); return t.offsetTop + t.offsetHeight <= g.oy + LR.s.TOP * g.cell + 1; })()"), f'messages stay off the blocks ({w}x{h})')
        page.evaluate('LR.fire(1.2)'); look('in flight'); page.evaluate('LR.hurry = 8')
        ready(page)
        page.click('#pause'); look('pause'); page.click('#p6'); look('settings'); page.click('#useit'); page.click('#settings [data-close]'); page.click('#p4'); look('how to play'); page.evaluate('LRBack()')
        page.evaluate("LRUpdate({ kind: 'game' })"); page.click('#p3'); look('home'); page.click('#pick'); look('levels'); page.evaluate('LRBack()')
        ok(page.evaluate("LR.S.run.s.shots") == 127 and page.is_visible('#upd') and page.inner_text('#play') == 'Continue level 1,290', f'home offers the update and the level that is under way ({w}x{h})')
        page.click('#ramp [data-n="1289"]'); look('leave a level'); page.click('#g1'); ready(page)
        page.evaluate(SET, [[4, 5, 1, 1]]); page.evaluate('LR.s.shots = 1; LR.s.x = 5.5; LR.fire(Math.PI / 2)'); page.wait_for_selector('#w1'); look('win')
        page.evaluate('LR.start(24)'); ready(page); page.evaluate(SET, [[15, 0, 1, 900]]); page.evaluate('LR.fire(1.2)'); page.wait_for_selector('#l1'); look('lose')
        ok(not wrong, f'every button is whole and large enough at {w}x{h}' + (': ' + '; '.join(wrong[:6]) if wrong else ''))
        page.context.close()

    page = browser.new_context(viewport=dict(width=412, height=960)).new_page()
    page.set_default_timeout(20000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    web = []
    page.on('request', lambda q: web.append(q.url) if not q.url.startswith(('file:', 'data:', 'blob:')) else None)
    page.add_init_script(log)
    page.goto(page_file.as_uri())
    page.wait_for_function('window.LR')
    # points: 10, 20, 30 within a throw, from 10 again in the next; the bar lights exactly the stars that the rules give
    begin(page, 24)
    ok(page.evaluate("""() => { const s = LR.s, g = LR.goal, keep = s.pts; let good = g.two > 0 && g.two < g.three; for (const v of [0, g.two - 10, g.two, g.three - 10, g.three, g.three * 3]) { s.pts = v; LR.hud(); const e = document.querySelectorAll('#goal svg.on').length;
        if (e != E.stars(g, v) || e != 1 + (v >= g.two) + (v >= g.three) || document.getElementById('pts').textContent != v.toLocaleString('en-US')) good = false; } s.pts = keep; LR.hud(); return good; }"""), 'the star bar matches the rules, just below and at each goal')
    begin(page, 24)
    page.evaluate('() => { const s = LR.s; for (let i = 0; i < s.N; i++) if (E.isBrick(s.T[i])) s.H[i] = 3; }')
    seen = []
    for _ in range(2):
        had = page.evaluate('[LR.s.pts, LR.s.left]')
        page.evaluate('LR.fire(1.2)')
        ready(page)
        if page.evaluate("LR.mode") != 'aim': break
        seen.append((page.evaluate('LR.s.pts') - had[0], had[1] - page.evaluate('LR.s.left')))
    ok(seen and max(k for _, k in seen) > 3 and all(p == 5 * k * (k + 1) for p, k in seen), f'a throw gives 10, 20, 30 and so on, and the next starts at 10 again: {seen}')
    now = page.evaluate('LR.s.pts')
    page.reload(); page.wait_for_function('window.LR'); page.click('#play'); ready(page)
    ok(page.evaluate('LR.s.pts') == now and page.inner_text('#pts') == f'{now:,}', 'points are saved with the level')
    k = page.evaluate("() => { const s = LR.s, r = E.lowest(s); let k = 0; for (let c = 0; c < s.W; c++) k += E.isBrick(s.T[r * s.W + c]); LR.S.pu[1] = 1; LR.use(1); return k; }")
    ok(k > 0 and page.evaluate('LR.s.pts') == now + 5 * k * (k + 1), f'the {k} blocks a power-up breaks build a chain too')
    page.reload(); page.wait_for_function('window.LR'); page.click('#play'); ready(page)
    left = page.evaluate('LR.s.left')
    page.evaluate('LR.fire(1.9)')
    ready(page)
    k += left - page.evaluate('LR.s.left')
    ok(page.evaluate('LR.s.pts') == now + 5 * k * (k + 1) and page.evaluate('LR.chain') == 0, f'the throw after it carries the chain on, to {k} blocks, also after a restart, and then it ends')
    part = page.evaluate('() => { const g = LR.goal; delete LR.S.run.s.pts; const d = LR.S.run.s.left; localStorage.setItem("lastRampart.v1", JSON.stringify(LR.S)); return Math.round(g.three * (1 - d / g.bricks) / 10) * 10; }')
    page.reload(); page.wait_for_function('window.LR'); page.click('#play'); ready(page)
    ok(page.evaluate('LR.s.pts') == part > 0, 'a level begun before there were points gets its fair share')
    # power-ups: ready, on, none left, in flight
    page.evaluate('LR.S.pu = [3, 2, 3, 0]; LR.hud()')
    say = lambda i: page.inner_text(f'#t-{i} b')
    page.click('#t-balls')
    ok([say(i) for i in ('quake', 'line', 'balls', 'lasers', 'guide')] == ['×3', '×2', 'On', 'None', '−25%'] and page.get_attribute('#t-balls', 'aria-pressed') == 'true', 'each power-up shows its count, On, None or its cost')
    page.click('#t-balls')
    ok(say('balls') == '×3', 'a second tap puts it back')
    page.click('#sizes button:nth-child(3)')
    ok(page.evaluate('LR.S.size') == 2, 'ball size is chosen with one tap')
    page.evaluate('LR.fire(1.2)')
    ok(page.evaluate("[...document.querySelectorAll('#tray button')].every(b => b.disabled)") and page.is_visible('#recall'), 'in flight the power-ups are off and Recall is there')
    page.click('#recall')
    ready(page)
    # the tray's lasers land where they hit something
    for n in (24, 25):
        few = 0
        for _ in range(12):
            begin(page, n)
            page.evaluate('LR.S.pu[3] = 1')
            few += page.evaluate("""() => { const s = LR.s, old = s.T.slice(), W = s.W; LR.use(3); let few = 0; for (let i = 0; i < s.N; i++) if (s.T[i] != old[i]) { let k = 0; if (s.T[i] == E.LROW) { for (let c = 0; c < W; c++) k += E.isBrick(s.T[i - i % W + c]); } else for (let y = i % W; y < s.N; y += W) k += E.isBrick(s.T[y]); if (k < 4) few++; } return few; }""")
        ok(few == 0, f'36 lasers from the tray all have at least four blocks on their line (level {n})')
    # the army is a mix of creatures, the same for equal numbers
    for n in (1, 2, 24, 61, 99, 143):
        begin(page, n)
        ok(page.evaluate("(() => { const all = LR.L.rows.flatMap(r => r.h.filter((h, c) => E.isBrick(r.t[c]))), k = all.map(LR.look), kinds = new Set(k).size; return kinds >= Math.min(4, new Set(all).size) && all.every((a, i) => all.every((b, j) => a > b ? k[i] >= k[j] : a != b || k[i] == k[j])); })()"), f'at least four kinds of creature on level {n}, stronger ones never weaker looking')
    # the dialogs: no waiting for the celebration, rating and flag only with the play log, a gift only the first time
    page.evaluate('LR.S.stars[24] = 0')
    for first in (True, False):
        begin(page, 24)
        page.evaluate(SET, [[6, 5, 1, 1]])
        page.evaluate('LR.s.pts = LR.goal.three - 10; LR.fire(Math.PI / 2)')  # the last block brings the third star
        page.wait_for_function("LR.mode == 'over'")
        page.mouse.click(206, 500)
        ok(page.is_visible('#w1') and page.is_visible('#w2') and page.is_visible('[data-f]') and page.is_visible('#gift') == first and 'Level 24 cleared in 1 throw' in page.inner_text('#card'), 'a tap brings the win screen at once, ' + ('with a gift' if first else 'and no second gift') + ', with Play again also after three stars')
    page.click('#w1')
    page.wait_for_function("LR.mode == 'aim' && LR.L.n == 25")
    page.click('#pause')
    page.click('#p5')
    ok(page.evaluate("Object.values(DOCS).some(d => d.flags && d.flags.length == 1)"), 'Flag something odd is kept in the play log')
    ok(page.evaluate('LRBack()') and page.is_hidden('#veil') and page.evaluate('LRBack()') and page.is_visible('#p1'), "the phone's back button closes and opens Pause")
    page.click('#p3')
    ok(page.evaluate('LRBack()') is False, 'on the home screen the back button leaves the game')
    page.evaluate('void LR.start(4321)')
    page.wait_for_selector('.wait')
    page.evaluate('LRBack()')
    page.wait_for_function('LR.S.proved[4321]', timeout=120000)
    page.wait_for_timeout(200)
    ok(page.is_visible('#home') and page.is_hidden('#veil'), 'going back while a level is being scouted stays on the home screen')
    ok(not web, 'nothing is loaded from the internet')
    page.context.close()


def saves(browser):
    """Old, damaged and differing saves must never cost the player anything."""
    def visit(web, app, extra=''):
        page = browser.new_context(viewport=dict(width=412, height=860)).new_page()
        page.set_default_timeout(20000)
        bad = []
        page.on('pageerror', lambda e: bad.append(str(e)))
        page.add_init_script(HOST + f""";if(!sessionStorage.getItem('in')){{sessionStorage.setItem('in',1);const w={json.dumps(web)},a={json.dumps(app)};if(w!=null)localStorage.setItem('lastRampart.v1',w);if(a!=null)sessionStorage.setItem('native',a)}};{extra}""")
        page.goto(page_file.as_uri())
        return page, bad

    old = dict(v=1, lv=37, stars={str(i): 1 + i % 3 for i in range(1, 37)}, pu=[4, 0, 2, 7], size=2, log=True, seen={'5': 1}, proved={}, rules=4, run=dict(n=37, ease=1, par=9, s=dict(T=[1] * 154, H=[9] * 154, M=[9] * 154)))
    page, bad = visit(json.dumps(old), None)
    ok(page.evaluate('[LR.S.lv, LR.S.stars, LR.S.pu, LR.S.size]') == [37, old['stars'], [4, 0, 2, 7], 2] and page.inner_text('#play') == 'Play level 37', 'a save from the previous rules keeps level, stars and power-ups, and drops the half-played level')
    ahead = dict(old, lv=40)
    for web, app, where in ((old, ahead, 'app'), (ahead, old, 'browser')):
        page, bad = visit(json.dumps(web), json.dumps(app))
        ok(page.evaluate('LR.S.lv') == 40, f"the save that is further on is used (the {where}'s)")
    page, bad = visit('{"v":1,"lv":5', json.dumps(old))
    ok(page.evaluate('LR.S.lv') == 37 and page.evaluate("localStorage.getItem('lastRampart.v1.unread.web')") == '{"v":1,"lv":5', "a damaged save is put aside, and the app's copy is used")
    page, bad = visit(None, 'damaged')
    ok(page.evaluate('LR.S.lv') == 1 and page.evaluate("localStorage.getItem('lastRampart.v1.unread.app')") == 'damaged', "a damaged copy in the app is put aside before it is replaced")
    page, bad = visit(None, 'damaged', "const put=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.includes('unread'))throw Error('full');return put.call(this,k,v)}")
    ok(page.evaluate("sessionStorage.getItem('native')") == 'damaged', 'a damaged copy that cannot be put aside is left alone')
    # a page that breaks while starting must not report that it started; a phone without roundRect must still work
    page, bad = visit(None, None, "document.addEventListener('DOMContentLoaded',()=>{setTimeout(()=>{throw Error('test')},100)})")
    page.wait_for_timeout(1700)
    ok(page.evaluate('CALLS') == [] and len(bad) == 1, 'a page with a script error does not tell the app that it started')
    page, bad = visit(None, None, 'delete CanvasRenderingContext2D.prototype.roundRect')
    begin(page, 5)
    page.wait_for_timeout(100)
    ok(not bad, 'the game also runs on a phone without roundRect')

def run(p):
    browser = p.chromium.launch()
    page = browser.new_context(viewport=dict(width=412, height=860), device_scale_factor=2).new_page()
    page.set_default_timeout(60000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script(HOST)
    page.goto(page_file.as_uri())
    page.wait_for_function('CALLS.length > 0')
    ok(page.evaluate('CALLS') == ['ready ' + version], f'the app is told that version {version} started properly')
    ok(page.evaluate("document.fonts.ready.then(() => [...document.fonts].map(f => f.status).join())") == 'loaded,loaded', 'both typefaces are built in')
    page.click('#set')
    ok(page.inner_text('#ver') == 'Version ' + version, 'the version is shown in Settings')
    page.click('#settings [data-close]')

    page.click('#play')
    page.wait_for_function("LR.mode == 'aim'")
    ok(page.is_hidden('#home') and page.inner_text('#lv').startswith('Level 1'), 'Play starts level 1')
    page.evaluate('LR.fire(1.2)')
    page.evaluate('LR.hurry = 5')
    ok(page.evaluate('LR.mode') == 'fly', 'a shot can be fired')
    page.wait_for_function("LR.mode == 'aim' && LR.s.shots == 1")
    ok(True, 'the balls come home and the next throw is ready')

    # progress code: out, refused when damaged, then back in on a "new phone"
    page.evaluate("""() => { const S = LR.S; S.lv = 24; S.stars = {}; for (let i = 1; i < 24; i++) S.stars[i] = 1 + i % 3; S.pu = [1, 3, 2, 5]; S.size = 0; S.run = null; }""")
    progress = 'JSON.stringify([LR.S.lv, LR.S.stars, LR.S.pu, LR.S.size])'
    before = page.evaluate(progress)
    page.click('#pause'); page.click('#p3'); page.click('#set')
    page.click('text=Copy my progress code')
    page.wait_for_function("document.getElementById('say').textContent")  # copying may open the code box itself, a moment later
    code = page.input_value('#code')
    if page.is_hidden('#code'):
        page.click('#useit')
    page.evaluate('() => { LR.S.lv = 1; LR.S.stars = {}; LR.S.pu = [3, 3, 3, 3]; LR.S.size = 1; }')
    fresh = page.evaluate(progress)
    for bad in ('hello', code[:-6]):
        page.fill('#code', bad)
        page.click('text=Use this code'); page.click('text=Use this code')
        ok(page.evaluate(progress) == fresh, f'a wrong progress code is refused ({bad[:8]}...)')
    page.fill('#code', code)
    page.click('text=Use this code')
    ok(page.evaluate(progress) == fresh, 'a good code asks before replacing progress')
    page.click('text=Use this code')
    ok(page.evaluate(progress) == before, 'the progress code brings back level, stars, power-ups and ball size')

    # the phone cleared the browser storage: the app's own copy must bring progress back
    page.evaluate('localStorage.clear()')
    ok(json.loads(page.evaluate("sessionStorage.getItem('native')"))['lv'] == 24, 'progress is also saved in the app')
    page.reload()
    page.wait_for_function('window.LR && CALLS.length > 0')
    ok(page.evaluate(progress) == before and '24' in page.inner_text('#play'), "progress is restored from the app's copy")
    boards(page)
    screens(browser)
    saves(browser)
    ok(not errors, 'no page errors' + (': ' + '; '.join(errors) if errors else ''))
    browser.close()

with sync_playwright() as p:
    try:
        run(p)
    except Exception as e:
        sys.exit(f'FAILED: {str(e).splitlines()[0]}' + (' | page errors: ' + '; '.join(errors) if errors else ''))
print('All page checks passed.')
