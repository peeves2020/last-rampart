// Rebuild game/proven.txt after a change to level generation or physics. Slow (300 levels: about 20 minutes). From the project folder, two at once:
//   node tests/table.js 1 300 & node tests/table.js 2 300 & wait
//   node tests/table.js join 300
// The first line proves odd and even levels (it can be stopped and restarted); the second writes game/proven.txt.
// A result is kept only while nothing it rests on has changed: each carries a fingerprint of the level itself, at every
// easing up to the proven one, and of all the engine code that plays (sizes, lasers, physics, turns, robot, proof).
// So a change to some levels only means proving those again; a change to the physics means all.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), out = path.join(root, 'build'), file = a => path.join(out, `table-${a}.json`);
function fingerprints(engine) { // of one engine file: (level, easing) => text
  const E = require(engine), src = fs.readFileSync(engine, 'utf8'), at = t => { const i = src.indexOf(t); if (i < 0) throw new Error('tests/table.js no longer finds "' + t + '" in the engine'); return i; };
  const play = src.slice(0, at('  // ---------- levels')) + src.slice(at('  // ---------- lasers'), at('  // ---------- corridor levels')) + src.slice(at('  // ---------- state'), at('  // ---------- points'));
  return (n, ease) => { const h = crypto.createHash('sha256').update(play); for (let e = 0; e <= ease; e++) h.update(JSON.stringify(E.gen(n, e))); return h.digest('hex').slice(0, 16); };
}
module.exports = { fingerprints };
if (require.main === module) {
  const E = require('../game/engine.js'), print = fingerprints(path.join(root, 'game/engine.js'));
  const read = a => { try { return JSON.parse(fs.readFileSync(file(a))); } catch (e) { return []; } }, good = a => read(a).filter(([n, e, p, f]) => f == print(n, e));
  const [a, b] = [process.argv[2], +process.argv[3]];
  if (!(b > 0) || !['1', '2', 'join'].includes(a)) { console.error('See the top of tests/table.js for how to run this.'); process.exit(1); }
  if (a == 'join') {
    const all = new Map([...good(1), ...good(2)].map(([n, e, p]) => [n, [e, p]])); let t = '';
    for (let n = 1; n <= b; n++) { const k = all.get(n); if (!k) { console.error(`Level ${n} has not been proved for this engine yet. game/proven.txt was not changed.`); process.exit(1); } if (k[0] > 35 || k[1] > 35) { console.error(`Level ${n} does not fit in two digits: ${k}. game/proven.txt was not changed.`); process.exit(1); } t += k[0].toString(36) + k[1].toString(36); }
    fs.writeFileSync(path.join(root, 'game/proven.txt'), t); console.log('game/proven.txt now holds', b, 'levels. Raise RULES in game/src.html if you have not yet.');
  } else {
    fs.mkdirSync(out, { recursive: true }); const o = new Map(good(a).map(r => [r[0], r])); console.log('levels', a, 'to', b, 'in steps of 2:', o.size, 'earlier results still hold');
    for (let n = +a; n <= b; n += 2) if (!o.has(n)) { const p = E.prove(n); if (E.replay(E.gen(n, p.ease), p.plan) != 'win') throw new Error('level ' + n + ': the winning game does not replay'); o.set(n, [n, p.ease, p.par, print(n, p.ease)]); fs.writeFileSync(file(a), JSON.stringify([...o.values()].sort((x, y) => x[0] - y[0]))); }
    console.log('levels', a, 'to', b, 'in steps of 2: done');
  }
}
