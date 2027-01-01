// The owner's rules, tested on small boards and on levels 1-300.
const E = require('../game/engine.js'), A = require('assert'), log = require('./replaylog.js');
let q0 = 1; const rand = () => (q0 = q0 * 16807 % 2147483647) / 2147483647; // same shots every run
const row = (o = {}, w = 11) => { const t = Array(w).fill(0), h = Array(w).fill(0); for (const k in o) { t[k] = o[k][0]; h[k] = o[k][1] || 0; } return { t, h }; };
const mk = rows => E.init({ balls: 10, rows });
const board = L => { const s = E.init(L); s.T.fill(0); s.H.fill(0); s.M.fill(0); s.q = []; s.left = 1; return s; }; // an empty board of that size
const corridors = [19, 21, 23].map(w => { for (let n = 5; ; n += 5) { const L = E.gen(n, 2); if (L.W == w) return L; } });

// a +1 or +2 that crosses the line is collected; a brick that crosses it loses
for (const [t, more] of [[E.PLUS, 1], [E.PLUS2, 2]]) {
  let s = mk([row({ 0: [1, 5] }), row({ 3: [t], 5: [E.LROW] })]); while (E.lowest(s) < s.ROWS - 2) E.endTurn(s, null);
  A.equal(s.balls, 10); let told = 0; E.endTurn(s, null, { autoPlus: (c, k) => { A.equal(c, 3); A.equal(k, t); told++; }, march() {} });
  A.equal(s.balls, 10 + more, 'a ball pickup that crosses the line must be collected'); A.equal(told, 1); A.equal(E.endTurn(s, null), 'lose');
  for (const L of [null, ...corridors]) { // and when a ball strikes it, on every board size
    s = L ? board(L) : mk([]); s.left = 1; s.balls = 10; s.T[5 * s.W + (s.W >> 1)] = t; const v = E.volley(s, Math.PI / 2, 10); while (E.tick(s, v)); E.endTurn(s, v); A.equal(s.balls, 10 + more, 'a struck ball pickup counts once');
  }
}
// one throw, one row
{ const s = mk([row({ 4: [1, 5] })]), r = E.lowest(s); E.endTurn(s, null); A.equal(E.lowest(s), r + 1, 'the army must drop exactly one row per throw'); }
// a laser takes 1 per ball from its whole row, is spent after the throw, and stays if no ball passed
{ let s = mk([row({ 0: [1, 50], 5: [E.LROW], 10: [1, 50] })]), v = E.volley(s, Math.PI / 2, 10); while (E.tick(s, v)); A.ok(s.H[s.W * 2] < 50 && s.H[s.W * 2] == s.H[s.W * 2 + 10]); E.endTurn(s, v); A.ok(!s.T.includes(E.LROW));
  s = mk([row({ 0: [1, 50], 5: [E.LROW] })]); E.endTurn(s, null); A.ok(s.T.includes(E.LROW), 'an unused laser stays'); }

// points: the goals for two and three stars
{ const t = require('fs').readFileSync(require('path').join(__dirname, '../game/proven.txt'), 'utf8').trim();
  for (let n = 1; n <= 300; n++) { const L = E.gen(n, parseInt(t[2 * n - 2], 36)), g = E.goals(L, parseInt(t[2 * n - 1], 36)); A.ok(g.two > 0 && g.two < g.three && g.three % 50 == 0 && g.two % 50 == 0, 'level ' + n + ' has odd goals'); A.ok(g.three < 5 * g.bricks * (g.bricks + 1), 'level ' + n + ': three stars cannot be reached'); A.equal(E.stars(g, 0), 1); A.equal(E.stars(g, g.two), 2); A.equal(E.stars(g, g.three), 3); A.equal(E.stars(g, g.three - 10), 2); } }
// a powder keg destroys all eight neighbours, whatever their numbers, and nothing further away; a second keg next to it goes off too
{ const f = () => row(Object.fromEntries([...Array(11).keys()].map(c => [c, [1, 900]]))), a = f(), b = f(); b.t[3] = E.KEG; b.h[3] = 5; b.t[4] = E.KEG; b.h[4] = 700;
  const s = mk([f(), a, b, f(), f()]), at = s.T.indexOf(E.KEG), r = (at / 11) | 0, left = s.left, died = []; E.damage(s, at, 5, { hit() {}, die: i => died.push(i) });
  for (let i = 0; i < s.N; i++) { const y = (i / 11) | 0, c = i % 11, inside = Math.abs(y - r) <= 1 && c >= 2 && c <= 5; if (inside) A.equal(s.T[i], 0, 'a keg must destroy everything around it'); else if (y >= 2 && y < 7) A.equal(s.H[i], 900, 'a keg must not reach further than its neighbours'); }
  A.equal(s.left, left - 12); A.equal(died.length, 12); }
// diagonal beams bounce off the side walls: squares worked out by hand, for a laser in the middle, near and at the edge
const beam = (s, r, c) => { // one ball straight up through the laser on a board full of bricks
  for (let i = 0; i < s.N; i++) if (i % s.W != c) { s.T[i] = 1; s.H[i] = s.M[i] = 50; } s.left = 999; const i = r * s.W + c; s.T[i] = E.LDIAG; s.x = c + 0.5;
  const v = E.volley(s, Math.PI / 2, 1); while (E.tick(s, v)); const o = {}; for (let k = 0; k < s.N; k++) if (E.isBrick(s.T[k]) && s.H[k] < 50) { A.equal(s.H[k], 48, 'one damage per square each time a ball passes: up and back down'); (o[(k / s.W) | 0] = o[(k / s.W) | 0] || []).push(k % s.W); } return o; };
A.deepEqual(beam(mk([]), 7, 5), { 0: [1, 9], 1: [0, 10], 2: [0, 10], 3: [1, 9], 4: [2, 8], 5: [3, 7], 6: [4, 6], 8: [4, 6], 9: [3, 7], 10: [2, 8], 11: [1, 9], 12: [0, 10], 13: [0, 10], 14: [1, 9], 15: [2, 8] }, 'diagonal laser in the middle');
A.deepEqual(beam(mk([]), 4, 0), { 0: [3, 4], 1: [2, 3], 2: [1, 2], 3: [1], 5: [1], 6: [1, 2], 7: [2, 3], 8: [3, 4], 9: [4, 5], 10: [5, 6], 11: [6, 7], 12: [7, 8], 13: [8, 9], 14: [9, 10], 15: [10] }, 'diagonal laser in the first column'); // (3,0), (5,0) lie in the ball's own open column; at (15,10) both arms meet
A.deepEqual(beam(mk([]), 8, 9), { 0: [1, 4], 1: [2, 5], 2: [3, 6], 3: [4, 7], 4: [5, 8], 5: [6], 6: [7, 10], 7: [8, 10], 9: [8, 10], 10: [7, 10], 11: [6], 12: [5, 8], 13: [4, 7], 14: [3, 6], 15: [2, 5] }, 'diagonal laser one from the edge'); // (5,9) and (11,9): own column

// ---------- every level ----------
const reach = (s, i) => { const t = s.T[i], r = (i / s.W) | 0, c = i % s.W, on = k => E.isBrick(s.T[k]) ? 1 : 0; let x = 0, y = 0; for (let k = 0; k < s.W; k++) x += on(r * s.W + k); for (let k = 0; k < s.ROWS; k++) y += on(k * s.W + c); return t == E.LROW ? x >= 4 : t == E.LCOL ? y >= 4 : t == E.LCROSS ? x >= 4 && y >= 4 : E.diagCells(s, i).reduce((a, k) => a + on(k), 0) >= 6; };
const way = s => { // side by side through open squares, from below the lowest brick to the open rows on top
  const { W, N, T } = s, seen = new Uint8Array(N), st = []; for (let i = N - W; i < N; i++) if (!E.isBrick(T[i])) { seen[i] = 1; st.push(i); }
  while (st.length) { const i = st.pop(), c = i % W; if (i < W * s.TOP) return true; for (const j of [i - W, i + W, c ? i - 1 : -1, c < W - 1 ? i + 1 : -1]) if (j >= 0 && j < N && !seen[j] && !E.isBrick(T[j])) { seen[j] = 1; st.push(j); } } return false; };
const longest = a => { let m = 0, k = 0; for (const x of a) m = Math.max(m, k = x ? 0 : k + 1); return m; };
const kinds = new Set(), widths = {}, layouts = new Set(), sides = []; let lasers = 0;
for (let n = 1; n <= 300; n++) for (const ease of [0, 4, 9, 17]) {
  const L = E.gen(n, ease), s = E.init(L), what = `level ${n}, easing ${ease}: `, rows = L.rows;
  A.deepEqual(L, E.gen(n, ease), what + 'not the same twice'); A.equal(L.corridor, n % 5 == 0); A.equal(L.boss, n % 10 == 0);
  rows.forEach(r => { A.equal(r.t.length, L.W); r.t.forEach((t, c) => { kinds.add(t); A.ok(E.isBrick(t) ? r.h[c] > 0 && r.h[c] <= 999 && r.h[c] % 1 == 0 : r.h[c] == 0, what + 'number out of range'); }); });
  const filled = c => rows.map(r => E.isBrick(r.t[c]));
  if (L.corridor) {
    if (!ease) { widths[L.W] = (widths[L.W] || 0) + 1; layouts.add(rows.map(r => r.t.map(t => E.isBrick(t) ? 1 : 0).join('')).join('|')); }
    A.ok([19, 21, 23].includes(L.W)); A.equal(L.ROWS, Math.floor(16 * L.W / 11)); A.equal(s.q.length, 0, what + 'a corridor is complete from the start'); A.ok(!rows.some(r => r.t.includes(E.KEG)));
    A.ok(rows.flatMap(r => r.t).filter(E.isLaser).length >= 2, what + 'too few lasers');
    // the page colours a wall by its share of the strongest: at least 3 of the 5 steps
    const h = rows.flatMap(r => r.h).filter(x => x), top = Math.max(...h); A.ok(new Set(h.map(x => Math.min(4, Math.floor(x * 5 / top)))).size >= 3, what + 'walls too equal in strength');
    // the sides are used, not filled: walls touch each one, and no lane runs free along it over the whole height
    for (const c of [0, L.W - 1]) { const k = filled(c).filter(x => x).length; A.ok(k >= 2, what + 'an empty side'); if (!ease) sides.push(k / rows.length); }
    // no sealed room
    const b = new Set(), st = []; for (let i = s.N - s.W; i < s.N; i++) { b.add(i); st.push(i); } while (st.length) { const i = st.pop(), c = i % s.W; for (const j of [i - s.W, i + s.W, c ? i - 1 : -1, c < s.W - 1 ? i + 1 : -1]) if (j >= 0 && j < s.N && !b.has(j) && !E.isBrick(s.T[j])) { b.add(j); st.push(j); } } A.equal(b.size + s.left, s.N, what + 'a sealed room');
  } else for (let c = 0; c < 11; c++) { const f = filled(c), side = c == 0 || c == 10; A.ok(longest(f) <= (side ? 3 : 6), what + 'column ' + c + ' stays open too long'); if (side) A.ok(f.filter(x => x).length >= 0.4 * f.length, what + 'side column too empty'); }
  // let the whole army arrive untouched: open rows on top, a way up, lasers worth their place, one row per throw
  for (let fresh = s.T, k = 0; ; k++) {
    for (let i = 0; i < s.TOP * s.W; i++) A.equal(s.T[i], 0, what + 'the rows under the ceiling must be open'); A.ok(way(s), what + 'no way up');
    for (let i = 0; i < (k ? (s.TOP + 1) * s.W : s.N); i++) if (E.isLaser(s.T[i]) && !(k && L.corridor)) { lasers++; A.ok(reach(s, i), what + 'a laser that strikes too little'); }
    const T = s.T.slice(), H = s.H.slice(), left = s.left; if (E.endTurn(s, null)) break; A.equal(s.left, left);
    for (let i = s.TOP * s.W; i < s.N - s.W; i++) if (s.T[i + s.W] != T[i] || s.H[i + s.W] != H[i]) A.fail(what + 'the board must drop exactly one row'); if (L.corridor) for (let i = 0; i < (s.TOP + 1) * s.W; i++) A.equal(s.T[i], 0, what + 'something new arrived in a corridor level');
  }
}
// triangles are an accent: never more than 15% of a level's bricks, about 10% on average
{ let all = 0, tri = 0; for (let n = 1; n <= 300; n++) for (const e of [0, 6, 12]) { let b = 0, t = 0; for (const r of E.gen(n, e).rows) for (const x of r.t) if (E.isBrick(x)) { b++; if (x >= E.TL && x <= E.BR) t++; } A.ok(t <= 0.15 * b, 'level ' + n + ' has too many triangles: ' + t + ' of ' + b); if (n % 5) { all += b; tri += t; } } A.ok(tri >= 0.08 * all && tri <= 0.12 * all, 'triangles should be about 10% of the bricks, not ' + tri / all); }
A.deepEqual(Object.keys(widths), ['19', '21', '23']); A.equal(layouts.size, 60, 'two corridor levels look the same');
const side = sides.reduce((a, b) => a + b) / sides.length, solid = sides.filter(x => x == 1).length; A.ok(side >= 0.3 && side <= 0.5, 'corridor sides should be 30-50% filled on average, not ' + side); A.ok(solid * 6 <= sides.length, 'too many solid sides: ' + solid);
for (let n = 301; n < 9000; n += 7) for (const e of [0, 12, 35]) E.gen(n, e); // later levels can always be made

// numbers never rise and nothing moves or appears during a throw
let bad = 0; for (let n = 1; n <= 300; n += 13) { const s = E.init(E.gen(n, 2)); for (let k = 0; k < 4; k++) { const H = s.H.slice(), T = s.T.slice(), M = s.M.slice(), v = E.volley(s, .3 + rand() * 2.5, s.balls, E.SIZES[k % 3]); while (E.tick(s, v)); for (let i = 0; i < s.N; i++) if (s.H[i] > H[i] || s.T[i] && (s.T[i] != T[i] || s.M[i] != M[i])) bad++; if (E.endTurn(s, v)) break; } }
A.equal(bad, 0, 'a brick gained strength, or moved, or appeared during a throw');
// a logged game replays exactly, tray included
for (const n of [24, 25]) { const L = E.gen(n, 9), s = E.init(L), d = { level: n, ease: 9, throws: [], tray: [] }, sum = () => s.H.reduce((a, b) => a + b, 0);
  for (let k = 0; k < 5; k++) {
    if (k == 1) { d.tray.push({ at: 1, tool: 'quake' }); [...s.T].map((t, i) => E.isBrick(t) ? Math.max(1, Math.round(s.H[i] * .2)) : 0).forEach((v, i) => v && E.damage(s, i, v)); }
    if (k == 2) { d.tray.push({ at: 2, tool: 'line' }); const r = E.lowest(s); s.T[r * s.W + 1] = s.T[r * s.W + 1] || 0; for (let i = r * s.W; i < (r + 1) * s.W; i++) { if (E.isBrick(s.T[i])) s.left--; s.balls += E.plusOf(s.T[i]); s.T[i] = s.H[i] = 0; } }
    const a = .4 + rand() * 2.3, t = { a, x: s.x, n: s.balls, r: E.SIZES[k % 3], hp: sum() }, v = E.volley(s, a, s.balls, t.r); while (E.tick(s, v)); t.ticks = v.t; t.hpAfter = sum(); d.throws.push(t); if (E.endTurn(s, v)) break; }
  const r = log(d); A.equal(r.bad, 0, 'the log of level ' + n + ' does not replay'); A.equal(r.out.length, d.throws.length); }
console.log('rules ok: levels 1-300 at 4 easings, corridor widths', JSON.stringify(widths), 'sides filled', (side * 100).toFixed(0) + '%, solid', solid, 'of', sides.length, '| lasers checked', lasers, '| cell types seen', [...kinds].sort((a, b) => a - b).join());
