// Aiming at joins, the lowest shot, and solid walls: for all three ball sizes and all four board widths.
const E = require('../game/engine.js'), A = require('assert');
let q0 = 1; const rand = () => (q0 = q0 * 16807 % 2147483647) / 2147483647; // same shots every run
const L = { 11: E.gen(1, 0) }; for (let n = 5; Object.keys(L).length < 4; n += 5) { const l = E.gen(n, 0); L[l.W] = L[l.W] || l; }
const empty = l => { const s = E.init(l); s.T.fill(0); s.H.fill(0); s.M.fill(0); s.q = []; s.left = 9; return s; };
for (const w in L) for (const r of E.SIZES) {
  const l = L[w], z = empty(l), { W, ROWS, k } = z, out = [w + ' columns, radius ' + r + ':'];
  // two neighbours in a rank: some landing points strike both, once each
  { let both = 0, n = 0; const y = ROWS >> 1, c = W >> 1; for (let x = c - 1; x <= c + 1; x += .005) { const s = empty(l); s.x = x; for (const d of [c - 1, c]) { s.T[y * W + d] = 1; s.H[y * W + d] = 9; } const v = E.volley(s, Math.PI / 2, 1, r); while (E.tick(s, v)); n++; const a = 9 - s.H[y * W + c - 1], b = 9 - s.H[y * W + c]; A.ok(a <= 1 && b <= 1); if (a && b) both++; }
    out.push('strikes both within', (both * .0025).toFixed(3), 'of a join'); A.ok(both > 0, 'no shot at the join strikes both bricks'); }
  // the lowest shot, left or right, strikes every square of the bottom row from any launcher position
  { let miss = 0, t = 0; const b = (ROWS - 1) * W, step = W == 11 ? .1 : .2; for (let x = .4 * k; x <= W - .4 * k + 1e-9; x += step) for (let c = 0; c < W; c++) for (const q of W == 11 ? [1, 2, 3, 4, 5] : [1]) { let ok = 0; for (const a of [E.MINA, Math.PI - E.MINA]) { if (ok) break; const s = empty(l); s.x = x; s.T[b + c] = q; s.H[b + c] = 99; const v = E.volley(s, a, 1, r); while (E.tick(s, v) && s.H[b + c] == 99); ok = s.H[b + c] < 99; } t++; if (!ok) miss++; }
    out.push('| lowest shot missed', miss, 'of', t); A.equal(miss, 0, 'the lowest shot misses part of the bottom row'); }
  // nothing slips through a solid wall, flat or upright
  { let through = 0; for (let i = 0; i < 2000; i++) { const s = empty(l), y = ROWS >> 1, c = W >> 1, flat = i % 2; s.x = flat ? .4 * k + rand() * (W - .8 * k) : .4 * k + rand() * (c - .8 * k); for (let j = 0; j < (flat ? W : ROWS); j++) { const m = flat ? y * W + j : j * W + c; s.T[m] = 1; s.H[m] = 30000; } if (!flat) { for (let j = c; j < W; j++) { s.T[(ROWS - 1) * W + j] = 1; s.H[(ROWS - 1) * W + j] = 30000; } }
      const v = E.volley(s, .06 + rand() * 3, 1, r); let q = 0; while (E.tick(s, v) && q++ < 2e4) if (v.out && (flat ? v.Y[0] < y + 1 : v.X[0] > c && v.Y[0] < ROWS - 1)) { through++; break; } }
    out.push('| slipped through a wall', through); A.equal(through, 0, 'a ball passed through a solid wall'); }
  console.log(out.join(' '));
}
