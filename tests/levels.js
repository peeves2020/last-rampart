// Does game/proven.txt still match the engine? If this fails, rebuild it with tests/table.js and raise RULES in src.html.
const E = require('../game/engine.js'), A = require('assert'), fs = require('fs'), path = require('path');
const t = fs.readFileSync(path.join(__dirname, '../game/proven.txt'), 'utf8').trim(), stale = n => `level ${n} no longer matches game/proven.txt: rebuild it with tests/table.js and raise RULES in game/src.html`;
A.ok(/^([0-9a-z]{2})+$/.test(t), 'game/proven.txt must be pairs of base-36 digits'); const known = t.length / 2, at = n => [parseInt(t[2 * n - 2], 36), parseInt(t[2 * n - 1], 36)];
// low levels, one corridor among them: prove again from scratch
for (const n of [1, 2, 4, 5, 8, 14]) { const p = E.prove(n); A.deepEqual([p.ease, p.par], at(n), stale(n)); A.equal(E.replay(E.gen(n, p.ease), p.plan), 'win', `level ${n}: the robot's win does not replay`); }
// a few later ones: only the robot's one recorded game, which is quick
const later = [50, 99, 150, 203, known].filter(n => n <= known && n > 14);
for (const n of later) { const [ease, par] = at(n), r = E.robot(E.gen(n, ease), 7, 77 + ease); A.ok(r.win && r.shots == par, stale(n)); }
console.log('levels ok:', known, 'in the table, 6 proved again, robot game repeated on', later.join(', '));
