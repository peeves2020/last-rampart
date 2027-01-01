// Last Rampart engine: pure rules, no drawing. Runs in the page, in a worker and in Node.
// Uses only + - * / and sqrt so every phone gets exactly the same levels.
const E = (() => {
  // W, ROWS, N, FLOOR are the normal level's sizes. Every level and state carries its own; corridor levels are finer (k = W / 11).
  // TOP: rows under the ceiling that stay open, so balls can get behind the army.
  const W = 11, TOP = 2, ROWS = 16, N = W * ROWS, R = 0.125, FLOOR = 16.55, STEP = 0.1, GAP = 16, FLAT = 0.0499, SIZES = [0.085, 0.125, 0.22]; // ball radius in normal squares: small, medium (the robot's), large
  // cell types
  const SQ = 1, TL = 2, TR = 3, BL = 4, BR = 5, KEG = 6, PLUS = 7, LROW = 8, LCOL = 9, LCROSS = 10, LDIAG = 11, PLUS2 = 12;
  const isBrick = t => t >= 1 && t <= 6, isLaser = t => t >= 8 && t <= 11, isPlus = t => t == PLUS || t == PLUS2, plusOf = t => t == PLUS ? 1 : t == PLUS2 ? 2 : 0;
  const rngOf = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  // sine/cosine by series, identical everywhere
  const sin = x => { const q = x * x; let s = x, t = x; for (let k = 1; k < 12; k++) { t *= -q / ((2 * k) * (2 * k + 1)); s += t; } return s; };
  const cos = x => sin(Math.PI / 2 - x);
  const MINA = 0.05; // flattest aim: low enough to sweep the whole bottom row from anywhere
  const dir = a => { a = Math.max(MINA, Math.min(Math.PI - MINA, a)); return [cos(a), -sin(a)]; };

  // ---------- levels ----------
  const STYLES = [
    (c, r) => (c + r) % 2 == 0,                                   // checker
    (c, r) => Math.abs(c - 5) <= (r % 6),                         // wedge
    (c, r) => Math.abs(c - 5) >= (r % 6),                         // inverse wedge
    (c, r) => c % 3 != 1 || r % 4 == 3,                           // pillars
    (c, r) => { const k = Math.abs(c - 5) + Math.abs(r % 7 - 3); return k <= 5 && k != 2 && k != 1; }, // hollow diamond
    (c, r) => r % 3 != 1 || c == 0 || c == 10,                    // ranks
    (c, r) => (Math.abs(c - 5) + r) % 4 < 2,                      // chevrons
    (c, r) => c < 4 || c > 6 || r % 5 == 0,                       // gate
    (c, r) => { const a = Math.abs(c - 5), k = r % 6; return a == k || a == k + 1 || a == 5 - k; }, // crossed blades
    (c, r) => (c >> 1) % 2 == (r >> 1) % 2 || c == 5,             // blocks
    (c, r) => { const k = r % 6; return k == 0 || k == 5 ? c % 2 == 0 : (Math.abs(c - 5) > 3 || Math.abs(c - 5) < 2); }, // fort
    (c, r) => Math.abs(c - 5) != (r * 2) % 6,                     // zigzag lanes
    (c, r) => c % 2 == 0 || r % 5 == 2,                           // columns
    (c, r) => { const a = Math.abs(c - 5), k = r % 7; return a < 5 && k > 0 && !(k > 3 && a < 2) && a + k > 1 && (k < 5 || a < 4); } // helm
  ];
  const isCorridor = n => n % 5 == 0, isBoss = n => n % 10 == 0; // every tenth is a tougher corridor
  const startBalls = n => Math.round(80 + 60 * (n - 1) / (n + 80) + Math.min(20, n / 100));
  const START = 8; // rows of an army that stand on the board at the start
  const gen = (n, ease) => isCorridor(n) ? maze(n, ease) : army(n, ease);
  function army(n, ease) {
    const rnd = rngOf(Math.imul(n, 2654435761) ^ 0x51ED), ri = k => Math.floor(rnd() * k);
    const balls = startBalls(n), phase = (n % 10) / 10;
    let total = Math.round(1.35 * Math.min(14, 8 + Math.floor(n / 9) + ri(3) - (n % 10 == 1 ? 1 : 0)));
    const T = [], rows = [];
    let a = ri(STYLES.length), b = ri(STYLES.length), cut = 5 + ri(3), off = ri(6), thin = 0.04 + rnd() * 0.16;
    if (n == 1) { a = 0; b = 0; thin = 0; }
    for (let r = 0; r < total; r++) {
      const s = STYLES[(Math.floor(r / cut) % 2) ? b : a], row = new Array(W).fill(0);
      for (let c = 0; c < 6; c++) { const on = s(c, r + off) && rnd() > thin; row[c] = row[W - 1 - c] = on ? SQ : 0; }
      const cnt = row.filter(x => x).length;
      if (cnt < 2) { const c = ri(5); row[c] = row[W - 1 - c] = SQ; }
      if (cnt > 9) { const c = 1 + ri(4); row[c] = row[W - 1 - c] = 0; }
      T.push(row);
    }
    // easing thins the ranks a little as well as weakening them
    { const q = rngOf(Math.imul(n, 7919) ^ 0xBEEF); let keep = 1; for (let k = 0; k < ease; k++) keep *= 0.95;
      for (let r = 0; r < total; r++) for (let c = 0; c < 6; c++) if (q() > keep && T[r][c] && T[r].filter(x => x).length > 3) T[r][c] = T[r][W - 1 - c] = 0; }
    fillGaps(T, total);
    wayUp(T, total, rngOf(Math.imul(n, 6007) ^ 0x3A7));
    if (n >= 2) slopes(T, total, 0.08 + 0.07 * rnd(), rnd);
    if (n >= 6) for (let k = 0, m = 1 + ri(2 + Math.min(2, n / 60 | 0)); k < m; k++) { const r = ri(total), c = ri(W); if (T[r][c] == SQ) T[r][c] = KEG; }
    // pickups and lasers in the gaps
    const put = (r, t) => { const f = []; for (let c = 0; c < W; c++) if (!T[r][c]) f.push(c); if (f.length > 1) { T[r][f[ri(f.length)]] = t; return 1; } return 0; };
    for (let r = 0; r < total; r++) if (rnd() < 0.5) put(r, PLUS);
    if (n >= 3) {
      const kinds = [LROW]; if (n >= 7) kinds.push(LCOL); if (n >= 9) kinds.push(LCROSS); if (n >= 14) kinds.push(LDIAG);
      const m = Math.max(1, Math.round(total * (0.18 + rnd() * 0.22)));
      // only where it strikes enough bricks, counting the rows that are on the board when its own has arrived
      const lay = (r, t) => { const f = [], a = Math.min(r, Math.max(0, total - START)); for (let c = 0; c < W; c++) if (!T[r][c] && worth(T, W, a, Math.min(total - 1, r + ROWS - TOP - 1), r, c, t)) f.push(c); if (!f.length) return 0; T[r][f[ri(f.length)]] = t; return 1; };
      const intro = { 3: LROW, 7: LCOL, 9: LCROSS, 14: LDIAG }[n]; if (intro) for (let r = Math.max(0, total - 3), q = 0; q < total && !lay((r + total - q) % total, intro); q++);
      for (let k = 0; k < m; k++) { let t = kinds[ri(kinds.length)]; if (t == LCROSS && rnd() < 0.5) t = LROW; const r = ri(total), j = kinds.indexOf(t); for (let q = 0; q < kinds.length && !lay(r, kinds[(j + q) % kinds.length]); q++); }
    }
    // strengths: rows share a number, some bricks are double; the rear ranks are tougher
    const f = Math.min(3.4, 2.2 + n / 50) * (0.9 + 0.3 * phase);
    let m = 1; for (let k = 0; k < ease; k++) m *= 0.94;
    const dbl = 0.16 + rnd() * 0.22, champ = n < 3 ? 0 : 0.08;
    for (let r = 0; r < total; r++) {
      const back = total > 1 ? 1 - r / (total - 1) : 0, base = Math.max(1, Math.min(500, Math.round(balls * f * m * (0.45 + 1.1 * back) * (0.85 + 0.3 * rnd()))));
      const h = new Array(W).fill(0);
      for (let c = 0; c < 6; c++) { const z = rnd(), two = z < champ * back * 2 ? 3 : z < champ * back * 2 + dbl ? 2 : 1; for (const k of [c, W - 1 - c]) { const t = T[r][k]; if (isBrick(t)) h[k] = Math.min(999, base * (t == SQ ? two : 1)); } }
      rows.push({ t: T[r], h });
    }
    return { n, balls, rows, boss: false, corridor: false, W, ROWS, TOP, FLOOR, k: 1 };
  }
  // Triangles: a few, up to the given share of the bricks, only on outside corners of groups, the biggest groups first.
  const LEAST = 4; // bricks in a group before it gets any
  function slopes(T, total, share, rnd) {
    const at = (r, c) => r < 0 || r >= total || c < 0 || c >= W ? 0 : T[r][c] ? 1 : 0, id = T.map(() => new Array(W).fill(0)), size = [0]; let all = 0;
    for (let r = 0; r < total; r++) for (let c = 0; c < W; c++) if (T[r][c]) {
      all++; if (id[r][c]) continue;
      const st = [[r, c]], k = size.length; size.push(0); id[r][c] = k;
      while (st.length) { const [y, x] = st.pop(); size[k]++; for (const [a, b] of [[y - 1, x], [y + 1, x], [y, x - 1], [y, x + 1]]) if (at(a, b) && !id[a][b]) { id[a][b] = k; st.push([a, b]); } }
    }
    const ch = [];
    for (let r = 0; r < total; r++) for (let c = 0; c < 5; c++) {
      const roll = rnd(), pick = rnd(); if (!T[r][c] || size[id[r][c]] < LEAST) continue;
      const u = at(r - 1, c), d = at(r + 1, c), l = c == 0 ? 1 : at(r, c - 1), q = at(r, c + 1), o = [];
      if (!d && !l) o.push(TR); if (!d && !q) o.push(TL); if (!u && !l) o.push(BR); if (!u && !q) o.push(BL);
      if (o.length) ch.push([roll * (1 + 6 / size[id[r][c]]), r, c, o[Math.floor(pick * o.length)]]);
    }
    ch.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    const M = { [TL]: TR, [TR]: TL, [BL]: BR, [BR]: BL }; let left = Math.floor(all * share);
    for (const [, r, c, t] of ch) { const o = W - 1 - c, k = T[r][o] ? 2 : 1; if (k > left) continue; T[r][c] = t; if (T[r][o]) T[r][o] = M[t]; left -= k; }
  }
  // No column may stay open for long: the first and last hold bricks in at least 40% of the rows and are never open for
  // more than SIDE rows running, the others never for more than MID. Fills the middle of the longest gap until that holds.
  const SIDE = 3, MID = 6;
  function fillGaps(T, total) {
    for (let c = 0; c < 6; c++) for (;;) {
      let full = 0, len = 0, at = 0, run = 0;
      for (let r = 0; r < total; r++) if (T[r][c]) { full++; run = 0; } else if (++run > len) { len = run; at = r; }
      if (len <= (c ? MID : SIDE) && (c || full * 10 >= total * 4)) break;
      T[at - (len >> 1)][c] = T[at - (len >> 1)][W - 1 - c] = SQ;
    }
  }
  // Carve the fewest bricks that leave an open path, square to square, from below the army to above it.
  // Side bricks stay, and enough bricks in every other column for the limit above, so the path winds.
  function wayUp(T, total, rnd) {
    const n = W * total, step = new Float64Array(n), put = (p, v) => p.forEach(i => { T[(i / W) | 0][i % W] = v; });
    const gap = c => { let run = 0; for (let r = 0; r < total; r++) if (T[r][c]) run = 0; else if (++run > MID) return r; return -1; }; // the last row of a gap that is too long
    let any = null;
    for (let go = 0; go < 200; go++) {
      const pin = go < 60 ? Infinity : 1e6; // walled in too often: go through, and mend the columns afterwards
      for (let i = 0; i < n; i++) { const c = i % W; step[i] = !T[(i / W) | 0][c] ? 1 + (go < 60 ? 0 : Math.floor(rnd() * 40)) : c == 0 || c == W - 1 ? Infinity : 1000 + Math.floor(rnd() * (go < 60 ? 8 : 1500)); }
      for (let c = 1; c < W - 1; c++) for (let p = -1; total - 1 - p > MID;) { const o = []; for (let r = p + 1; r <= p + MID + 1; r++) if (T[r][c]) o.push(r); p = o[Math.floor(rnd() * o.length)]; step[p * W + c] = pin; }
      const path = route(step, n); if (!path) continue;
      const cut = path.filter(i => T[(i / W) | 0][i % W]), on = new Set(path), add = []; if (!any) any = cut; put(cut, 0);
      let ok = true;
      for (let c = 1; c < W - 1 && ok; c++) for (let e; ok && (e = gap(c)) >= 0;) { ok = false; for (const d of [3, 4, 2, 5, 1, 6, 0]) { const i = (e - d) * W + c; if (!on.has(i)) { add.push(i); put([i], SQ); ok = true; break; } } }
      if (ok) return;
      put(add, 0); put(cut, SQ);
    }
    if (any) put(any, 0); else for (let r = 0; r < total; r++) T[r][5] = 0; // last resort: the way up matters most
  }
  // the cheapest way from the lowest row (the last W squares) to the first, or null
  function route(step, n) {
    const cost = new Float64Array(n).fill(Infinity), from = new Int16Array(n).fill(-1), done = new Uint8Array(n);
    for (let i = n - W; i < n; i++) cost[i] = step[i];
    for (;;) {
      let b = -1; for (let i = 0; i < n; i++) if (!done[i] && cost[i] < (b < 0 ? Infinity : cost[b])) b = i;
      if (b < 0) return null;
      if (b < W) { const o = []; for (let i = b; i >= 0; i = from[i]) o.push(i); return o; }
      done[b] = 1; const c = b % W;
      for (const j of [b - W, b + W, c ? b - 1 : -1, c < W - 1 ? b + 1 : -1]) if (j >= 0 && j < n && cost[b] + step[j] < cost[j]) { cost[j] = cost[b] + step[j]; from[j] = b; }
    }
  }

  // ---------- lasers ----------
  // A diagonal beam reflects off the side walls, so both arms run to the ceiling and to the red line.
  const fold = (p, W) => { p = ((p % (2 * W)) + 2 * W) % (2 * W); return p < W ? p : 2 * W - 1 - p; };
  function diagCells(s, i) { const { W, ROWS } = s, r = (i / W) | 0, c = i % W, o = []; for (let y = 0; y < ROWS; y++) { const j = y - r; if (!j) continue; const a = fold(c + j, W), b = fold(c - j, W); o.push(y * W + a); if (b != a) o.push(y * W + b); } return o; }
  // would a laser of type t at row r, column c of these rows strike enough bricks? Rows a..b are on the board with it.
  function worth(T, w, a, b, r, c, t) {
    let x = 0, y = 0, z = 0; const on = (r, c) => isBrick(T[r][c]) ? 1 : 0;
    for (let k = 0; k < w; k++) x += on(r, k);
    for (let k = a; k <= b; k++) { y += on(k, c); if (k != r) { const p = fold(c + k - r, w), q = fold(c - k + r, w); z += on(k, p) + (p == q ? 0 : on(k, q)); } }
    return t == LROW ? x >= 4 : t == LCOL ? y >= 4 : t == LCROSS ? x >= 4 && y >= 4 : z >= 6;
  }

  // ---------- corridor levels ----------
  // A finer board of long straight walls, one square thick, with lanes between them. It is all there from the start.
  const MAZES = ['galleries', 'shafts', 'rings', 'halls', 'spiral', 'elbows'], FIRM = [33, 22, 22, 34, 26, 29]; // evens out how hard the layouts are
  function mazeKind(n) { // every six corridor levels show all six layouts, in a new order
    const j = n / 5 - 1, b = Math.floor(j / 6), order = b => { const q = rngOf(Math.imul(b + 1, 48271) ^ 0x2C9), o = [0, 1, 2, 3, 4, 5]; for (let i = 5; i > 0; i--) { const k = Math.floor(q() * (i + 1)), t = o[i]; o[i] = o[k]; o[k] = t; } return o; };
    const o = order(b); if (b && order(b - 1)[5] == o[0]) o.reverse();
    return o[j % 6];
  }
  function maze(n, ease) {
    const rnd = rngOf(Math.imul(n, 2654435761) ^ 0x7C3), ri = k => Math.floor(rnd() * k), boss = isBoss(n), balls = startBalls(n);
    const w = 19 + 2 * ri(3), k = w / 11, rows = Math.floor(16 * w / 11), kind = mazeKind(n), h = rows - TOP - [6, 10, 10, 8, 10, 9][kind] + ri(2);
    const G = []; for (let r = 0; r < h; r++) G.push(new Array(w).fill(0));
    let id = 0; const group = [0], tall = {}; let g0 = 0; // group: which part of the maze a wall belongs to, strongest first
    // a wall takes a new number; where two cross, the older one keeps the square
    const across = (r, a, b) => { group[++id] = g0; for (let c = a; c <= b; c++) if (!G[r][c]) G[r][c] = id; };
    const down = (c, a, b) => { group[++id] = g0; tall[id] = 1; for (let r = a; r <= b; r++) if (!G[r][c]) G[r][c] = id; };
    const open = (r, c, dr, dc, m) => { for (let i = 0; i < m; i++) G[r + dr * i][c + dc * i] = 0; };
    // cut a length into lanes of 1 to 3 squares, each followed by a wall; tougher levels have fewer, stronger walls
    const lane = () => boss ? 3 + ri(2) : 2 + ri(3);
    const lanes = len => { const o = []; let p = 0; while (p < len) { const f = [2, 3, 4].filter(s => len - p - s == 0 || len - p - s >= 2), s = f[boss && f.length > 1 && rnd() < 0.7 ? f.length - 1 : ri(f.length)]; p += s; o.push(p); } return o; };
    if (kind == 0) { // long lanes from side to side, with staggered openings
      const y = [0, ...lanes(h - 1)], ends = ri(3);
      y.forEach((r, i) => {
        g0 = [1, 0, 2, 3][Math.floor(i * 4 / y.length)]; across(r, 0, w - 1); const g = 3 + ri(2), o = 2 + ri(3);
        if (ends) open(r, i % 2 ? w - o - g : o, 0, 1, g);
        else if (i % 2) open(r, (w - 5) / 2, 0, 1, 5); else { open(r, o, 0, 1, 3); open(r, w - 3 - o, 0, 1, 3); }
      });
    } else if (kind == 1) { // tall shafts between a sill and a lintel, joined by windows
      across(0, 0, w - 1); across(h - 1, 0, w - 1);
      const x = [0, ...lanes(w - 1)], z = x.length - 1;
      x.forEach((c, i) => { g0 = 1 + Math.min(2, Math.floor(Math.min(i, z - i) * 6 / (z + 1))); down(c, 1, h - 2); const g = 2 + ri(2); if (i && i < z) open(i % 2 ? 3 + ri(2) : h - 4 - g - ri(2), c, 1, 0, g); });
      for (let i = 0; i < z; i++) open(i % 2 ? 0 : h - 1, x[i] + 1, 0, 1, x[i + 1] - x[i] - 1);
    } else if (kind == 2) { // rings inside rings, with gates by turns above and below, left and right
      let l = 0, r = w - 1, t = 0, b = h - 1, i = 0;
      while (r - l >= 4 && b - t >= 4) {
        g0 = Math.min(3, i * 2); across(t, l, r); across(b, l, r); g0 = Math.min(3, i * 2 + 1); down(l, t + 1, b - 1); down(r, t + 1, b - 1);
        const g = i ? 3 : 4, at = (a, b) => a + 1 + ri(b - a - g);
        if (i % 2) { open(at(t, b), l, 1, 0, g); open(at(t, b), r, 1, 0, g); } else { open(b, at(l, r), 0, 1, g); open(t, at(l, r), 0, 1, g); }
        i++; l += lane(); r -= lane(); t += lane(); b -= lane();
      }
    } else if (kind == 3) { // two great halls that cross, with lanes opening onto them
      const g = 3, x = (w - g) >> 1, y = ((h - g) >> 1) + ri(3) - 1;
      const flat = (r, end, d, a, b) => { while (r * d <= end * d) { across(r, a, b); r += d * (2 + ri(2)); } };
      const high = (c, end, d, a, b) => { while (c * d <= end * d) { down(c, a, b); c += d * (2 + ri(2)); } };
      flat(0, y - 1, 1, 0, x - 1); g0 = 3; flat(h - 1, y + g, -1, x + g, w - 1);
      g0 = 1; high(w - 1, x + g, -1, 0, y - 1); g0 = 2; high(0, x - 1, 1, y + g, h - 1);
    } else if (kind == 4) { // one long lane: up the side, along the top, out there or on around to the heart
      let l = lane(), r = w - 1, t = 0, b = h - 1;
      across(0, 0, r); open(0, w - 4 - ri(3), 0, 1, 3); down(0, 1, b); across(b, l, r); down(r, 1, b - 1);
      for (;;) {
        t += lane(); if (b - t < 2) break; down(l, t, b - 1);
        r -= lane(); if (r - l < 2) break; across(t, l + 1, r);
        b -= lane(); if (b - t < 2) break; down(r, t + 1, b);
        l += lane(); if (r - l < 2) break; across(b, l, r - 1);
      }
    } else { // lanes that go up, turn one corner and run to the side
      across(0, 0, w - 1); open(0, w - 5 - ri(3), 0, 1, 3); down(0, 1, h - 1);
      let c = lane(), r = lane(), i = 0;
      while (c < w - 5 && r < h - 3) {
        g0 = Math.min(3, i + 1); down(c, r, h - 1); across(r, c + 1, w - 1);
        if (i % 2 && c < w - 8) open(r, w - 5 - ri(2), 0, 1, 3); else open(h - r > 9 ? h - 8 : h - 3, c, 1, 0, 3);
        c += lane(); r += lane(); i++;
      }
    }
    // The sides are used, not filled: of a wall standing flush against the edge usually only a part stays, high, low or halfway.
    for (const x of [0, w - 1]) {
      const all = rnd() < 0.12, want = Math.round(h * ((kind == 2 ? 0.4 : 0.2) + 0.4 * rnd())), at = ri(3); let flat = 0, len = 0, end = 0, run = 0;
      for (let r = 0; r < h; r++) if (tall[G[r][x]]) { if (++run > len) { len = run; end = r; } } else { run = 0; if (G[r][x]) flat++; }
      if (all || !len) continue;
      const keep = Math.min(len, Math.max(flat < 2 ? 3 : 0, want - flat)), a = end - len + 1, p = a + (at == 0 ? 0 : at == 1 ? len - keep : (len - keep) >> 1);
      for (let r = 0; r < h; r++) if (tall[G[r][x]] && (keep < 3 || r < p || r >= p + keep)) G[r][x] = 0;
    }
    if (rnd() < 0.5) for (const r of G) r.reverse();
    if (kind == 4) for (let i = 1; i <= id; i++) group[i] = Math.floor((i - 1) * 4 / id); // spiral: weaker towards the heart
    // Each wall has one number of its own. Four clearly different strengths, one per group; together they hold as much as if all were equal.
    let m = 1; for (let i = 0; i < ease; i++) m *= 0.94;
    const share = [0, ...group.slice(1).map(g => [0.97, 0.7, 0.5, 0.3][g] * (0.95 + 0.1 * rnd()))];
    let cells = 0, sum = 0, top = 0; for (const r of G) for (const v of r) if (v) { cells++; sum += share[v]; } for (const v of share) top = Math.max(top, v);
    const f = Math.min(999 / top, balls * FIRM[kind] * (boss ? 1.12 : 1) * Math.sqrt(cells) / sum), num = [0], seen = {};
    for (let i = 1; i <= id; i++) { let v = Math.max(1, Math.round(f * m * share[i])); while (seen[v]) v = v > 1 ? v - 1 : 999; seen[v] = 1; num.push(v); }
    const T = G.map(r => r.map(v => v ? SQ : 0));
    // pickups and lasers, in the lanes and spread out
    let free = []; for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (!G[r][c]) free.push([r, c]);
    const put = (t, ok) => { const f = ok ? free.filter(ok) : free; if (!f.length) return 0; const [r, c] = f[ri(f.length)]; T[r][c] = t; free = free.filter(([y, x]) => Math.abs(y - r) + Math.abs(x - c) > 3); return 1; };
    const kinds = [LROW]; if (n >= 7) kinds.push(LCOL); if (n >= 9) kinds.push(LCROSS); if (n >= 14) kinds.push(LDIAG);
    for (let i = 2 + ri(3); i > 0; i--) for (let j = ri(kinds.length), q = 0; q < kinds.length; q++) { const t = kinds[(j + q) % kinds.length]; if (put(t, ([r, c]) => worth(T, w, 0, h - 1, r, c, t))) break; }
    for (let i = 5 + ri(4); i > 0; i--) put(PLUS2);
    // the launcher stands a little lower at 23 columns, or the lowest shot would pass over the first squares
    return { n, balls, rows: T.map((t, r) => ({ t, h: G[r].map(v => num[v]) })), boss, corridor: true, W: w, ROWS: rows, TOP, FLOOR: rows + Math.max(0.55 * k, (w - 10.5) / 10), k, kind: MAZES[kind] };
  }

  // ---------- state ----------
  function init(L) {
    const w = L.W || W, rows = L.ROWS || ROWS, k = w / 11, n = w * rows;
    const s = { W: w, ROWS: rows, N: n, TOP: L.TOP == null ? TOP : L.TOP, FLOOR: L.FLOOR || rows + 0.55 * k, k, gap: Math.round(GAP * k),
      T: new Uint8Array(n), H: new Int16Array(n), M: new Int16Array(n), q: L.rows.map(r => ({ t: r.t.slice(), h: r.h.slice() })), balls: L.balls, x: w / 2, shots: 0, left: 0, gain: 0, used: [], low: 0 };
    for (const r of s.q) for (const t of r.t) if (isBrick(t)) s.left++;
    // a corridor board is complete from the start; an army keeps arriving
    if (L.corridor) { s.q.forEach((r, y) => { for (let c = 0; c < w; c++) { const i = (s.TOP + y) * w + c; s.T[i] = r.t[c]; s.H[i] = s.M[i] = r.h[c]; } }); s.q = []; }
    else { const m = Math.min(START, s.q.length); for (let i = 0; i < m; i++) advance(s); }
    return s;
  }
  const clone = s => ({ W: s.W, ROWS: s.ROWS, N: s.N, TOP: s.TOP, FLOOR: s.FLOOR, k: s.k, gap: s.gap, T: s.T.slice(), H: s.H.slice(), M: s.M.slice(), q: s.q.slice(), balls: s.balls, x: s.x, shots: s.shots, left: s.left, gain: s.gain, used: s.used.slice(), low: s.low });
  // everything steps down one row; returns true if the wall is breached
  function advance(s, ev) {
    const { T, H, M, W } = s, b = s.N - W, e = s.TOP * W;
    for (let c = 0; c < W; c++) if (isBrick(T[b + c])) return true;
    for (let c = 0; c < W; c++) if (isPlus(T[b + c])) { s.balls += plusOf(T[b + c]); if (ev) ev.autoPlus(c, T[b + c]); }
    T.copyWithin(W, 0, b); H.copyWithin(W, 0, b); M.copyWithin(W, 0, b);
    for (let c = 0; c < W; c++) T[c] = H[c] = M[c] = 0;
    // the next rank arrives below the open rows
    const r = s.q.pop(); if (r) for (let c = 0; c < W; c++) if (r.t[c]) { T[e + c] = r.t[c]; H[e + c] = M[e + c] = r.h[c]; }
    return false;
  }
  function lowest(s) { for (let i = s.N - 1; i >= 0; i--) if (isBrick(s.T[i])) return (i / s.W) | 0; return -1; }

  function damage(s, i, d, ev) {
    const t = s.T[i]; if (!isBrick(t)) return;
    s.H[i] -= d; if (s.H[i] > 0) { if (ev) ev.hit(i); return; }
    s.H[i] = 0; s.T[i] = 0; s.left--; if (ev) ev.die(i, t);
    if (t == KEG) { const { W, ROWS } = s, r = (i / W) | 0, c = i % W; for (let y = Math.max(0, r - 1); y <= Math.min(ROWS - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(W - 1, c + 1); x++) damage(s, y * W + x, s.H[y * W + x], ev); } // a keg takes all eight neighbours with it, whatever their numbers
  }
  function fire(s, i, ev) {
    const { W, ROWS } = s, t = s.T[i], r = (i / W) | 0, c = i % W;
    if (!s.used.includes(i)) s.used.push(i); if (ev) ev.laser(i, t);
    if (t == LROW || t == LCROSS) for (let x = 0; x < W; x++) damage(s, r * W + x, 1, ev);
    if (t == LCOL || t == LCROSS) for (let y = 0; y < ROWS; y++) damage(s, y * W + c, 1, ev);
    if (t == LDIAG) for (const j of diagCells(s, i)) damage(s, j, 1, ev);
  }

  // ---------- balls ----------
  let cd = 0, cx = 0, cy = 0, cr = R; // contact depth and normal, and the reach being tested
  let touched = []; // the bricks struck in the latest bounce
  function contact(t, u, v) { // u,v relative to the cell
    if (t == SQ || t == KEG) {
      const p = u < 0 ? 0 : u > 1 ? 1 : u, q = v < 0 ? 0 : v > 1 ? 1 : v, dx = u - p, dy = v - q, d2 = dx * dx + dy * dy;
      if (d2 >= cr * cr) return false;
      if (d2 > 1e-12) { const d = Math.sqrt(d2); cd = cr - d; cx = dx / d; cy = dy / d; return true; }
      const m = Math.min(u, 1 - u, v, 1 - v); cd = m + cr; cx = cy = 0; if (m == u) cx = -1; else if (m == 1 - u) cx = 1; else if (m == v) cy = -1; else cy = 1; return true;
    }
    const fx = t == TR || t == BR, fy = t == BL || t == BR; if (fx) u = 1 - u; if (fy) v = 1 - v;
    const S = Math.SQRT1_2;
    if (u >= 0 && v >= 0 && u + v <= 1) { const h = (1 - u - v) * S, m = Math.min(u, v, h); cd = m + cr; if (m == h) { cx = S; cy = S; } else if (m == u) { cx = -1; cy = 0; } else { cx = 0; cy = -1; } }
    else {
      let k = (u - v + 1) / 2; k = k < 0 ? 0 : k > 1 ? 1 : k; let px = k, py = 1 - k, b = (u - px) * (u - px) + (v - py) * (v - py);
      const a = u < 0 ? 0 : u > 1 ? 1 : u, d1 = (u - a) * (u - a) + v * v; if (d1 < b) { b = d1; px = a; py = 0; }
      const e = v < 0 ? 0 : v > 1 ? 1 : v, d3 = u * u + (v - e) * (v - e); if (d3 < b) { b = d3; px = 0; py = e; }
      if (b >= cr * cr) return false; const d = Math.sqrt(b) || 1e-9; cd = cr - d; cx = (u - px) / d; cy = (v - py) / d;
    }
    if (fx) cx = -cx; if (fy) cy = -cy; return true;
  }
  // a volley: n balls fired one after another in the same direction
  function volley(s, a, n, r = R) { const d = dir(a); return { n, r: r * s.k, dx: d[0], dy: d[1], x0: s.x, out: 0, t: 0, live: 0, first: -1, X: new Float64Array(n), Y: new Float64Array(n), VX: new Float64Array(n), VY: new Float64Array(n), A: new Int32Array(n).fill(-1), I: new Int16Array(n).fill(-1), home: 0 }; }
  function moveBall(s, v, i, ev, ghost) {
    const R = v.r, W = s.W, ROWS = s.ROWS;
    let vx = v.VX[i], vy = v.VY[i];
    // straight flight, no time limit: only walls and bricks change a ball's path
    let x = v.X[i] + vx * STEP, y = v.Y[i] + vy * STEP, hit = 0;
    if (x < R) { x = 2 * R - x; vx = -vx; hit = 1; } else if (x > W - R) { x = 2 * (W - R) - x; vx = -vx; hit = 1; }
    if (y < R) { y = 2 * R - y; vy = -vy; hit = 1; }
    if (y < ROWS + R) {
      const T = s.T; cr = R;
      for (let it = 0; it < 2; it++) {
        const c0 = Math.max(0, Math.floor(x - R)), c1 = Math.min(W - 1, Math.floor(x + R)), r0 = Math.max(0, Math.floor(y - R)), r1 = Math.min(ROWS - 1, Math.floor(y + R));
        let bd = 0, bx = 0, by = 0, bi = -1;
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const k = r * W + c, t = T[k]; if (t >= 1 && t <= 6 && contact(t, x - c, y - r) && cd > bd) { bd = cd; bx = cx; by = cy; bi = k; } }
        if (bi < 0) break;
        x += bx * bd; y += by * bd; const p = vx * bx + vy * by;
        if (p < 0) { vx -= 2 * p * bx; vy -= 2 * p * by; if (Math.abs(vy) < FLAT) { vy = vy < 0 ? -FLAT : FLAT; vx = (vx < 0 ? -1 : 1) * Math.sqrt(1 - FLAT * FLAT); } // never dead level, or it would never come home
          hit = 2;
          // a ball that lands on the join between two bricks strikes both
          touched = [bi]; cr = R * 1.3;
          for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const k = r * W + c, t = T[k]; if (k != bi && t >= 1 && t <= 6 && contact(t, x - c, y - r) && cx * bx + cy * by > 0.75) touched.push(k); }
          cr = R; if (!ghost) for (const k of touched) damage(s, k, 1, ev); }
      }
      if (x < R) x = R; else if (x > W - R) x = W - R;
      if (!ghost && y < ROWS && y > 0) {
        const c = Math.min(W - 1, Math.floor(x)), r = Math.floor(y), k = r * W + c, t = T[k];
        if (t >= 7) { const ux = x - c - 0.5, uy = y - r - 0.5; if (ux * ux + uy * uy < (R + 0.3) * (R + 0.3)) { if (isPlus(t)) { T[k] = 0; s.gain += plusOf(t); if (ev) ev.plus(k, t); } else if (v.I[i] != k) { v.I[i] = k; fire(s, k, ev); } } }
        else if (v.I[i] >= 0 && v.I[i] != k) v.I[i] = -1;
      }
    }
    v.X[i] = x; v.Y[i] = y; v.VX[i] = vx; v.VY[i] = vy; return hit;
  }
  // one tick of the whole volley; returns false when every ball is home
  function tick(s, v, ev) {
    const FLOOR = s.FLOOR;
    if (v.out < v.n && v.t % s.gap == 0) { const i = v.out++; v.X[i] = v.x0; v.Y[i] = FLOOR - v.r; v.VX[i] = v.dx; v.VY[i] = v.dy; v.A[i] = 0; v.live++; }
    v.t++;
    for (let i = v.home; i < v.out; i++) {
      if (v.A[i] < 0) continue;
      moveBall(s, v, i, ev);
      if (v.Y[i] > FLOOR - v.r && v.VY[i] > 0) { v.A[i] = -1; v.live--; if (v.first < 0) v.first = Math.max(0.4 * s.k, Math.min(s.W - 0.4 * s.k, v.X[i])); if (ev) ev.land(i, v.X[i]); }
    }
    while (v.home < v.out && v.A[v.home] < 0) v.home++;
    return s.left > 0 && (v.live > 0 || v.out < v.n);
  }
  // after a throw: collect, clear spent lasers, march. Returns 'win' | 'lose' | ''
  function endTurn(s, v, ev) {
    if (v && v.first >= 0) s.x = v.first; s.shots++; s.balls += s.gain; s.gain = 0;
    for (const i of s.used) if (isLaser(s.T[i])) s.T[i] = 0; s.used.length = 0;
    if (!s.left) return 'win';
    let k = 1; if (lowest(s) < 0) k = Math.min(4, Math.max(1, s.q.length));
    for (let i = 0; i < k; i++) if (advance(s, ev)) return 'lose';
    if (ev) ev.march(k); const l = lowest(s); if (l > s.low) s.low = l;
    return '';
  }

  // ---------- robot player ----------
  function threat(s) { let v = 0; const { W, TOP } = s, d = s.ROWS - 1 - TOP; for (let i = TOP * W; i < s.N; i++) { const t = s.T[i]; if (isBrick(t)) { const r = (((i / W) | 0) - TOP) / d, q = r * r; v += s.H[i] * (0.3 + q * q * 5); } } return v - s.gain * 2; }
  function robot(L, K, seed) {
    const rnd = rngOf(seed ^ Math.imul(L.n, 40503)); let s = init(L); const plan = [];
    while (true) {
      let best = null, bv = Infinity, ba = 0;
      for (let k = 0; k < K; k++) { const a = MINA + 0.06 + (Math.PI - 2 * MINA - 0.12) * (k + rnd()) / K, c = clone(s), v = volley(c, a, c.balls); while (tick(c, v)); const val = c.left ? threat(c) : -1e9; if (val < bv) { bv = val; ba = a; best = [c, v]; if (!c.left) break; } }
      plan.push(ba); s = best[0]; const e = endTurn(s, best[1]);
      if (e) return { win: e == 'win', shots: s.shots, low: s.low, plan };
      if (plan.length > 60) return { win: false, shots: 60, low: s.ROWS - 1, plan };
    }
  }
  const SMART = 7;
  // find the toughest version of level n that the skilled robot beats without the tray.
  // One win proves it can be beaten; needing several out of TRIES sets how hard it feels.
  const TRIES = 6;
  function prove(n) {
    const hard = isBoss(n) || n % 10 >= 8, wins = Math.max(2, (n < 4 ? 5 : n < 12 ? 4 : 3) - (hard ? 1 : 0));
    for (let ease = 0; ; ease++) {
      const L = gen(n, ease), r = robot(L, SMART, 77 + ease); if (!r.win) continue;
      let w = 1; for (let k = 1; k < TRIES && w < wins && w + TRIES - k >= wins; k++) if (robot(L, SMART, 77 + ease + k * 101).win) w++;
      if (w < wins) continue;
      // people see fewer angles than the robot does: go a little easier than its limit, and record its win there
      for (let e = ease + 1; ; e++) { const q = robot(gen(n, e), SMART, 77 + e); if (q.win) return { ease: e, par: q.shots, plan: q.plan }; }
    }
  }
  function replay(L, plan) { const s = init(L); for (const a of plan) { const v = volley(s, a, s.balls); while (tick(s, v)); const e = endTurn(s, v); if (e) return e; } return 'unfinished'; }
  // ---------- points ----------
  // The bricks broken in one round (a throw and the power-ups used just before it) give 10, 20, 30 and so on; the next round starts at 10 again.
  // Goals follow the size of the level and the robot's number of throws: breaking the same share every throw gives 5 * bricks * (share + 1).
  const worthOf = k => 10 * k;
  function goals(L, par) { let b = 0; for (const r of L.rows) for (const t of r.t) if (isBrick(t)) b++; const even = 5 * b * (b / par + 1), three = Math.round(even * (L.corridor ? 1.6 : 1.3) / 50) * 50; return { bricks: b, three, two: Math.round(three * 0.8 / 50) * 50 }; }
  const stars = (goal, points) => points >= goal.three ? 3 : points >= goal.two ? 2 : 1;
  return { SIZES, get touched() { return touched; }, W, ROWS, N, R, FLOOR, STEP, GAP, MINA, SQ, TL, TR, BL, BR, KEG, PLUS, LROW, LCOL, LCROSS, LDIAG, PLUS2, TOP, isBrick, isLaser, isPlus, plusOf, isBoss, isCorridor, gen, diagCells, init, clone, advance, lowest, damage, volley, moveBall, tick, endTurn, robot, prove, worthOf, goals, stars, replay, dir, startBalls };
})();
if (typeof module !== 'undefined') module.exports = E;
