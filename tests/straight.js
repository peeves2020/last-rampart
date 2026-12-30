// Every step of every ball: its direction may change only on a step that touched a wall or brick, and it always comes home.
const A = require('assert'), E = require('../game/engine.js'); let n = 0, bent = 0, lost = 0;
const fly = (s, a, r) => { const v = E.volley(s, a, 1, r); v.X[0] = s.x; v.Y[0] = s.FLOOR - v.r; v.VX[0] = v.dx; v.VY[0] = v.dy; for (let k = 1; ; k++) { const p = v.VX[0], q = v.VY[0], h = E.moveBall(s, v, 0, null); n++; if (!h && (p != v.VX[0] || q != v.VY[0])) bent++; if (Math.abs(v.VX[0] ** 2 + v.VY[0] ** 2 - 1) > 1e-6) bent++; if (v.Y[0] > s.FLOOR - v.r && v.VY[0] > 0) return k; if (k > 1e6) { lost++; return k; } } };
let empty = 0, full = 0; const seen = {};
for (let l = 1; l <= 60; l += l < 30 && l % 5 == 0 ? 5 : 1) { // an empty board of each width, then real levels of both kinds
  const L = E.gen(l, 4), k = L.k; if (l > 30 && l % 7 && l % 5) continue;
  if (!seen[L.W]) { seen[L.W] = 1; for (let x = .4 * k; x <= L.W - .4 * k; x += .8 * k) for (let a = E.MINA; a < Math.PI - E.MINA; a += .02) { const s = E.init(L); s.T.fill(0); s.left = 1; s.x = x; empty = Math.max(empty, fly(s, a, E.R) / (250 * k)); } }
  for (let a = E.MINA, i = 0; a < Math.PI - E.MINA; a += .05, i++) full = Math.max(full, fly(E.init(L), a, E.SIZES[i % 3]) / (250 * k));
}
console.log('steps', n, 'widths', Object.keys(seen).join(), '| bent in open air', bent, '| never came home', lost, '| longest flight', empty.toFixed(0), 's on an empty board,', full.toFixed(0), 's in a level, without the speed-up');
A.equal(Object.keys(seen).length, 4); A.equal(bent, 0, 'a ball bent in open air'); A.equal(lost, 0, 'a ball never came home');
