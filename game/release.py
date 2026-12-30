"""Builds the game and prepares updates for the installed apps.

  python3 game/release.py --preview        build the current source to build/index.html, for testing only
  python3 game/release.py "What changed"   test, then make the next version in live/ (players see this text)
  python3 game/release.py --undo           go back to the previous release, sent out as a new, higher version

Nothing here reaches a phone until live/ is committed and pushed. Phones only move to higher version numbers,
so an undo is a new version with the older game inside. releases/ holds the last few releases, newest last;
an undo drops the unwanted one, so a second --undo goes back one further."""
import hashlib, json, pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME, LIVE, OLD, BUILD = ROOT / 'game', ROOT / 'live', ROOT / 'releases', ROOT / 'build'
KEEP = 5
STAMP = re.compile(r'const VERSION = (\d+), NOTES = ')


def stop(why):
    sys.exit('STOPPED, nothing was changed in live/. ' + why)


def quoted(text):  # as JavaScript text that is safe inside a <script>
    return json.dumps(text, ensure_ascii=False).replace('<', '\\u003c')


def check(page, n):
    left = re.findall(r'/\*[A-Z]+\*/', page)
    if left:
        stop('The built page still has unfilled placeholders: ' + ', '.join(sorted(set(left))))
    found = STAMP.findall(page)
    if found != [str(n)]:
        stop(f'The built page should say version {n} exactly once, but it says {found or "nothing"}.')


def build(n, notes):
    page = (GAME / 'src.html').read_text(encoding='utf-8')
    for mark, text in (('/*ENGINE*/', (GAME / 'engine.js').read_text(encoding='utf-8')),
                       ('/*TABLE*/', (GAME / 'proven.txt').read_text(encoding='utf-8').strip()),
                       ('/*VERSION*/0', str(n)), ("/*NOTES*/''", quoted(notes))):
        if page.count(mark) != 1:
            stop(f'game/src.html should contain {mark} exactly once, but it is there {page.count(mark)} times.')
        page = page.replace(mark, text)
    check(page, n)
    return page


def restamp(page, n, notes):  # the same game under a new version number and note
    m = STAMP.search(page)
    if not m:
        stop('The earlier release has no version line that can be changed.')
    _, end = json.JSONDecoder().raw_decode(page, m.end())
    page = f'{page[:m.start()]}const VERSION = {n}, NOTES = {quoted(notes)}{page[end:]}'
    check(page, n)
    return page


def stored():
    return {int(f.stem[1:]): f for f in OLD.glob('v*.html') if f.stem[1:].isdigit()} if OLD.exists() else {}


def current():
    """version.json, after making sure that live/ is sound and the live page is kept in releases/."""
    if not (LIVE / 'version.json').exists():
        return {'version': 0, 'minShell': 1, 'shell': 1}
    v = json.loads((LIVE / 'version.json').read_text(encoding='utf-8'))
    page = (LIVE / 'index.html').read_bytes() if (LIVE / 'index.html').exists() else b''
    if hashlib.sha256(page).hexdigest() != v.get('sha256'):
        stop('live/index.html does not match live/version.json, so one of them was changed by hand. Restore live/ from git first.')
    newer = [n for n in stored() if n > v['version']]
    if newer:
        stop(f'releases/ has version {max(newer)}, but live/ is at {v["version"]}. Phones may already have the higher one. Restore live/ and releases/ from git first.')
    return v


def test(command, what):
    print(f'Checking {what}...', flush=True)
    try:
        r = subprocess.run(command, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=1500)
    except (OSError, subprocess.TimeoutExpired) as e:
        stop(f'The check of {what} could not finish: {e}')
    if r.returncode:
        print(r.stdout)
        stop(f'The check of {what} failed. The details are above.')
    print('  passed')


def test_page(page):
    BUILD.mkdir(exist_ok=True)
    f = BUILD / 'candidate.html'
    f.write_bytes(page.encode())
    test([sys.executable, 'tests/page.py', str(f)], 'the finished page in a phone-sized browser')


def publish(v, n, notes, page, drop=()):
    OLD.mkdir(exist_ok=True)
    LIVE.mkdir(exist_ok=True)
    if v['version'] and v['version'] not in stored():  # first use: keep the release that is live now
        (OLD / f'v{v["version"]}.html').write_bytes((LIVE / 'index.html').read_bytes())
    data = page.encode()
    (OLD / f'v{n}.html').write_bytes(data)
    have = stored()
    for k in set(drop) | set(sorted(have)[:-KEEP]):
        if k in have:
            have[k].unlink()
    (LIVE / 'index.html').write_bytes(data)
    v.update(version=n, notes=notes, sha256=hashlib.sha256(data).hexdigest(), bytes=len(data))
    (LIVE / 'version.json').write_text(json.dumps(v, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'\nVersion {n} is ready in live/ ({len(data) // 1024} KB). Players will read: "{notes}"')
    print('It is NOT sent out yet. With the owner\'s yes, commit live/, releases/ and game/ together and push.')


def main(args):
    if len(args) != 1:
        sys.exit(__doc__ if not args else 'Put the whole text in one pair of quotes, for example: python3 game/release.py "Easier level 12"')
    a = args[0].strip()
    if a == '--preview':
        n = json.loads((LIVE / 'version.json').read_text(encoding='utf-8'))['version'] if (LIVE / 'version.json').exists() else 0
        page = build(n, '')
        BUILD.mkdir(exist_ok=True)
        (BUILD / 'index.html').write_bytes(page.encode())
        print('Preview built: build/index.html. Nothing in live/ changed.')
    elif a == '--undo':
        v = current()
        older = sorted(k for k in stored() if k < v['version'])
        if not older:
            stop('There is no earlier release to go back to.')
        back, n = older[-1], v['version'] + 1
        notes = f'Went back to how the game was in version {back}.'
        page = restamp(stored()[back].read_text(encoding='utf-8'), n, notes)
        test_page(page)  # not the rule tests: those read the current source, which may be what is broken
        publish(v, n, notes, page, drop=(back, v['version']))
        print(f'It holds the game from version {back}. Version {v["version"] - 1} is withdrawn.')
        print('game/ still has the newer source. Put that right too, or the next normal release brings the unwanted change back.')
    elif not a:
        stop('Say in a few words what changed. Players see it after the update.')
    elif a.startswith('-'):
        stop(f'{a} is not an option. Use --preview, --undo, or a short text about what changed.')
    else:
        v = current()
        n = v['version'] + 1
        page = build(n, a)
        test(['bash', 'tests/run.sh'], 'the game rules and levels')
        test_page(page)
        publish(v, n, a, page)


main(sys.argv[1:])
