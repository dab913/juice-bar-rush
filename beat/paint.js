'use strict';
// Draws the board the way BoardView.swift does, on the same 390-wide board and in the same colors. It only draws: board.js keeps the game, the buttons and what a screen reader says.

const INK = '#072b4f', SUN = '#ffcb14', GAP = 31, RING = 3 * GAP / Math.PI, LEFT = 195 - 4.5 * GAP, GLASS = 84, JUICE = 62;
const KINDS = 'RYBWOKGDM';
const COLOR = ['ff2438', 'ffc800', '3355ff', 'fffdf5', 'ff8200', '9adb1c', '8a35dc', 'ff3fa4', '16a34a'];
const TINT = ['ff9c94', 'ffe25e', '9db4ff', 'c27b3e', 'ffb26b', 'cbef8e', 'c9a2f2', 'ffabd6', '8fdda6'];
const BLEND = { RY: 'ff7a00', YB: '35c22f', RB: '9b2be0', RW: 'ff82b0', YW: 'ffe873', BW: '7daaff', RYB: 'd8553b', RYW: 'ffa184', RBW: 'cf8cf0', YBW: '8fe07a', RO: 'ff5226', YO: 'ffaa12', BO: 'b2529a', WO: 'ffbe85', RK: 'f0586e', YK: 'c6e41c', BK: '1fa896', WK: 'c4ec96', OK: 'd6b81c', RG: 'c42e86', YG: 'b98a5c', WG: 'c9a0ee', OG: 'c45a66', KG: '8f8a84', YD: 'ff8a5c', BD: '9a48d0', WD: 'ff9fd0', OD: 'ff6060', KD: 'cf8c66', GD: 'c43ac0', RM: 'f0585e', YM: 'a8cf2c', BM: '1f86a8', WM: 'a6e3b0', OM: 'd09a24', GM: '5a6cae', DM: 'e0708a' };

const rgb = hex => [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const fade = (hex, a) => `rgba(${rgb(hex).join()},${a})`;
const white = a => `rgba(255,255,255,${a})`;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const colorOf = f => COLOR[KINDS.indexOf(f)];
const juiceOf = list => {
  const s = [...list].sort((a, b) => KINDS.indexOf(a) - KINDS.indexOf(b)).join('');
  return BLEND[s] || [...s].slice(1).reduce((c, f, i) => mix(c, colorOf(f), 1 / (i + 2)), colorOf(s[0]));
};
// The same number between 0 and 1 every time, for things that should look uneven but not move about.
const odd = (i, seed) => { const v = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453; return v - Math.floor(v); };

const art = Object.fromEntries([...KINDS, 'padlock'].map(name => {
  const img = new Image();
  img.src = `art/${name}.webp`;
  return [name, img];
}));

/** Where the belt and everything round it goes, on a board 390 wide. */
function layout(width, height, deep) {
  const scale = Math.max(0.1, Math.min(width / 390, height / 470)), tall = height / scale, beltY = Math.max(Math.min(tall * 0.4, 300), Math.min(tall - 2 * RING - 206, 50 + 37 * deep, 300));
  const point = position => {
    const i = position % 24, right = LEFT + 9 * GAP, mid = beltY + RING;
    if (i <= 9) return [LEFT + i * GAP, beltY];
    if (i < 12) { const a = (i - 9) / 3 * Math.PI; return [right + Math.sin(a) * RING, mid - Math.cos(a) * RING]; }
    if (i <= 21) return [LEFT + (21 - i) * GAP, beltY + 2 * RING];
    const a = (i - 21) / 3 * Math.PI;
    return [LEFT - Math.sin(a) * RING, mid + Math.cos(a) * RING];
  };
  const lane = (c, n, gaps) => n === 3 ? [88, 195, 302][c] : point(gaps[n][c])[0];
  return {
    scale, inset: (width - 390 * scale) / 2, height: tall, beltY, middle: beltY + RING, glassTop: beltY + 2 * RING + 48, queueTop: beltY + 2 * RING + 139, point, crate: Math.min(50, (beltY - 50) / deep - 3),
    crateX: (c, n) => n === 5 ? 55.5 + 69.75 * c : lane(c, n, rules.TOP), cupX: (c, n) => lane(c, n, rules.BOT),
  };
}

function painter(canvas) {
  const g = canvas.getContext('2d');
  let L, S, l, t, calm, moves;

  // Everything that's moving, and when it started.
  function begin(level, state) {
    L = level; S = state;
    const never = list => list.map(() => -9);
    moves = { born: Array(24).fill(-9), chute: Array(24).fill(null), tapped: never(L.crates), dropped: never(L.crates), slide: L.crates.map(() => 0), shake: never(L.crates), rise: L.cups.map(() => 0), pile: L.cups.map(() => []), landed: never(L.cups), filled: never(L.cups), flights: [], served: [], sprays: [] };
  }

  // ---- Shapes ----
  const box = (x, y, w, h, r) => { const p = new Path2D(); p.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.min(r, Math.max(0, w) / 2, Math.max(0, h) / 2)); return p; };
  const oval = (x, y, w, h) => { const p = new Path2D(); p.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7); return p; };
  const dot = (x, y, r) => oval(x - r, y - r, 2 * r, 2 * r);
  const down = (y0, y1, ...colors) => { const s = g.createLinearGradient(0, y0, 0, y1); colors.forEach((c, i) => Array.isArray(c) ? s.addColorStop(c[0], c[1]) : s.addColorStop(i / (colors.length - 1), c)); return s; };
  const over = (x0, x1, ...colors) => { const s = g.createLinearGradient(x0, 0, x1, 0); colors.forEach((c, i) => Array.isArray(c) ? s.addColorStop(c[0], c[1]) : s.addColorStop(i / (colors.length - 1), c)); return s; };
  const glow = (x, y, r0, r1, a, b) => { const s = g.createRadialGradient(x, y, r0, x, y, r1); s.addColorStop(0, a); s.addColorStop(1, b); return s; };
  const fill = (p, c) => { g.fillStyle = c; g.fill(p); };
  const line = (p, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(p); };
  const inside = (p, draw) => { g.save(); g.clip(p); draw(); g.restore(); };
  const path = d => new Path2D(d);
  const write = (s, size, c, x, y) => { g.font = `${size}px JuiceBarDisplay, ui-rounded, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, x, y + size * 0.05); };
  const fruit = (f, x, y, r) => { if (art[f].complete) g.drawImage(art[f], x - 1.3 * r, y - 1.3 * r, 2.6 * r, 2.6 * r); };
  const ball = (x, y, r, light, dark) => {
    fill(dot(x, y + 2.5, r + 3), glow(x, y + 2.5, r * 0.7, r + 3, 'rgba(3,21,43,.6)', 'rgba(3,21,43,0)'));
    fill(dot(x, y, r + 1.3), down(y - r, y + r, '#fff', '#d9c7a8'));
    fill(dot(x, y, r), glow(x - r * 0.3, y - r * 0.4, 0, r * 1.5, '#' + light, '#' + dark));
    fill(oval(x - r * 0.62, y - r * 0.86, r * 1.24, r * 0.7), down(y - r * 0.86, y - r * 0.16, white(0.75), white(0.05)));
  };
  const drop = (x, y, r, vx, vy, c) => {
    if (r < 0.3) return;
    g.save(); g.translate(x, y); g.save(); g.rotate(Math.atan2(vy, vx)); g.scale(1 + Math.min(0.9, Math.hypot(vx, vy) / 260), 1);
    fill(dot(0, 0, r), glow(0, 0, 0, r, fade(c, 0.5), fade(c, 1))); g.restore();
    fill(oval(-r * 0.6, -r * 0.68, r * 0.62, r * 0.46), white(0.9)); g.restore();
  };
  const jug = () => [L.cups.length === 4 ? 86 : 98, GLASS + 11];
  const NECK = 0.41, BELLY = 0.62, FOOT = 0.35;
  function glassShape(x, y, w, h, { dip = 11, open, big } = {}) {
    if (big) {
      const n = w * NECK, f = w * FOOT, low = y + h * 0.56;
      return path(`M${open ? '' : `${x - n},${y}Q${x},${y + dip} `}${x + n},${y}Q${x + w * BELLY},${low} ${x + f},${y + h - 3}Q${x + f - 1},${y + h} ${x + f - 6},${y + h}H${x - f + 6}Q${x - f + 1},${y + h} ${x - f},${y + h - 3}Q${x - w * BELLY},${low} ${x - n},${y}${open ? '' : 'Z'}`);
    }
    return path(`M${open ? '' : `${x - w / 2},${y}Q${x},${y + dip} `}${x + w / 2},${y}L${x + w * 0.37},${y + h - 6}Q${x + w * 0.36},${y + h} ${x + w * 0.28},${y + h}H${x - w * 0.28}Q${x - w * 0.36},${y + h} ${x - w * 0.37},${y + h - 6}L${x - w / 2},${y}${open ? '' : 'Z'}`);
  }
  const rainbow = (x, w, a) => over(x - w / 2, x + w / 2, ...['ff5a66', 'ffd84a', '62db5c', '5cc8ff', 'be6bff'].map(c => fade(c, a)));

  // ---- The belt ----
  function belt(fraction) {
    const x = LEFT - RING, w = 9 * GAP + 2 * RING, y = l.beltY, rim = ['ffefc4', 'ffbe55'], track = ['05162e', '0e3564'], black = '000000';
    const ring = (d, colors, lower = 0) => fill(box(x - d, y - d + lower, w + 2 * d, 2 * RING + 2 * d, RING + d), down(y - d, y + 2 * RING + d, ...colors));
    ring(22, ['rgba(3,21,43,.45)', 'rgba(3,21,43,.45)'], 8);
    ring(22, ['#7a3e08', '#7a3e08'], 1.5);
    ring(22, ['#fff', '#' + rim[0], '#' + rim[1], '#' + mix(rim[1], black, 0.25), '#' + mix(rim[1], 'ffffff', 0.25)]);
    ring(18.5, ['#' + mix(rim[1], black, 0.35), '#' + rim[1], '#' + rim[0]]);
    ring(15.5, ['#' + mix(track[1], black, 0.55), '#' + mix(track[1], black, 0.55)]);
    ring(14.5, ['#' + track[0], '#' + track[1]]);
    for (let i = 0; i < 24; i++) {
      const [px, py] = l.point(i + fraction);
      fill(dot(px, py + 1.8, 13.2), '#3778b5');
      fill(dot(px, py, 12.6), glow(px, py - 5, 3, 18, '#' + mix('07203f', black, 0.6), '#' + mix('123c6e', 'ffffff', 0.1)));
    }
    const free = rules.room(S), full = 9 * GAP, top = l.middle - 13;
    fill(box(LEFT - 5, top - 1, full + 10, 28, 14), down(top, top + 27, '#c9842f', '#fff8e6'));
    fill(box(LEFT - 3, top + 1, full + 6, 24, 12), down(top, top + 25, '#e6d3b0', '#fff9ec'));
    if (free > 0) {
      const wide = Math.max(18, full * free / 24), c = free < 6 ? ['#ff8a75', '#e0352c'] : free < 12 ? ['#ffd166', '#f59300'] : ['#5cf0dc', '#00b3b8'];
      fill(box(LEFT, l.middle - 9, wide, 18, 9), down(l.middle - 9, l.middle + 9, ...c));
      fill(box(LEFT + 5, l.middle - 6.5, wide - 10, 4.5, 2.2), white(0.5));
    }
    write(free === 1 ? '1 space free' : `${free} spaces free`, 15, INK, 195, l.middle);
  }

  // ---- Glasses ----
  function tumbler(x, y, layers, big) {
    const [w, h] = big ? jug() : [74, GLASS], p = glassShape(x, y, w, h, { big });
    const half = at => { if (!big) return w / 2 - w * 0.13 * (at - y) / (h - 6); const k = clamp((at - y) / (h - 3)); return w * ((1 - k) ** 2 * NECK + 2 * k * (1 - k) * BELLY + k * k * FOOT); };
    const lip = half(y), mouth = oval(x - lip, y - 5.5, 2 * lip, 11);
    fill(mouth, white(0.22)); line(mouth, white(0.55), 1.5);
    fill(p, over(x - w / 2, x + w / 2, [0, white(0.55)], [0.16, white(0.16)], [0.6, white(0.1)], [0.86, white(0.2)], [1, white(0.5)]));
    const floor = y + h - 9, foot = half(floor) - 5;
    const pool = big ? glassShape(x, y, w - 10, h - 9, { big }) : path(`M${x + w / 2 - 5},${y}L${x + foot},${floor - 4}Q${x},${floor + 6} ${x - foot},${floor - 4}L${x - w / 2 + 5},${y}`);
    const tops = [floor];
    for (const [part] of layers) tops.push(tops.at(-1) - part * (JUICE + h - GLASS));
    const top = tops.at(-1);
    if (top < floor - 1) {
      inside(pool, () => {
        for (let i = layers.length - 1; i >= 0; i--) if (layers[i][0] > 0.01) {
          const c = layers[i][1], at = tops[i + 1];
          fill(path(`M${x - w},${at}Q${x},${at + 14} ${x + w},${at}V${y + h}H${x - w}Z`), over(x - w / 2, x + w / 2, [0, '#' + mix(c, '000000', 0.12)], [0.22, '#' + mix(c, 'ffffff', 0.28)], [0.5, '#' + c], [1, '#' + mix(c, '000000', 0.2)]));
        }
        if (!calm) for (let n = 0; n < 5; n++) { const up = (t * 0.35 + n * 0.37) % 1; fill(dot(x + Math.sin(n * 2.4 + up * 4) * w * 0.26, floor - 4 - up * (floor - top - 10), 1.4 + n % 3 * 0.6), white(0.55 * (1 - up * 0.6))); }
      });
      const c = layers.filter(q => q[0] > 0.01).at(-1)[1], wide = half(top) - 5, face = oval(x - wide, top - 4.5, 2 * wide, 9);
      fill(face, down(top - 4.5, top + 4.5, '#' + mix(c, '000000', 0.06), '#' + mix(c, 'ffffff', 0.5))); line(face, white(0.55), 1);
    }
    line(pool, white(0.28), 1);
    fill(oval(x - w * 0.27, y + h - 6.5, w * 0.54, 4), white(0.65));
    const edge = down(y, y + h, '#fff', '#bfe6ec');
    line(glassShape(x, y, w, h, { open: true, big }), edge, 3.2); line(mouth, edge, 2.6);
    if (big) { const s = path(`M${x - lip + 13},${y - 4.6}Q${x - lip + 1},${y - 5} ${x - lip - 9},${y - 5}Q${x - lip - 3},${y + 1} ${x - lip - 1},${y + 12}`); fill(s, white(0.4)); line(s, edge, 2.8); return; }
    line(path(`M${x - w * 0.375},${y + 15}L${x - w * 0.315},${y + h - 32}M${x - w * 0.3},${y + h - 23}L${x - w * 0.295},${y + h - 20}`), white(0.8), 4.5);
    line(path(`M${x + w * 0.395},${y + 13}L${x + w * 0.33},${y + h - 20}`), white(0.45), 2);
  }
  function handle(x, y, w, h, thick) {
    const p = path(`M${x},${y}C${x + w * 1.35},${y - 2} ${x + w * 1.35},${y + h} ${x - 2},${y + h}`);
    line(p, fade('072b4f', 0.35), thick + 3); line(p, down(y - h * 0.3, y + h * 1.4, '#fff', '#bfe6ec'), thick);
  }
  function straw(x, y, angle, long, side, turn, arm) { // the same straw as bendyStraw() in Shop.swift
    const r = 6.5, neck = r * turn, all = long + neck + arm;
    const at = (s, t) => { const a = clamp((s - long) / neck) * turn, past = Math.max(0, s - long - neck), u = t * side; return [side * (r - (r - u) * Math.cos(a) + past * Math.sin(a)), -Math.min(s, long) - (r - u) * Math.sin(a) - past * Math.cos(a)]; };
    const half = s => s > long && s < long + neck ? 3.5 + 0.7 * Math.sin((s - long) / neck * 4 * Math.PI) ** 2 : 3.5;
    const run = (from, to, t) => { const n = Math.max(1, Math.floor(Math.abs(to - from) / 0.8)); return Array.from({ length: n + 1 }, (_, i) => { const s = from + (to - from) * i / n; return at(s, t(s)); }); };
    const trace = (points, shut) => path('M' + points.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join('L') + (shut ? 'Z' : '')), across = [-3, -2, -1, 0, 1, 2, 3];
    const body = trace([...run(0, long, () => -3.5), ...run(long, all, s => -half(s)), ...run(all, long, half), ...run(long, 0, () => 3.5)], true);
    g.save(); g.translate(x, y); g.rotate(angle); fill(body, '#fff');
    inside(body, () => {
      for (let s = -5; s < all + 5; s += 10) fill(trace([...across.map(k => at(s + k * 0.85, k * 1.5)), ...[...across].reverse().map(k => at(s + 5 + k * 0.85, k * 1.5))], true), '#ff4438');
      line(trace(run(0, all, () => 3 * side)), 'rgba(7,43,79,.13)', 2); line(trace(run(0, all, () => -1.4 * side)), 'rgba(255,255,255,.4)', 1.3);
      for (const k of [1, 2, 3]) line(trace([at(long + neck * k / 4, -4), at(long + neck * k / 4, 4)]), 'rgba(7,43,79,.2)', 0.8);
    });
    g.translate(...at(all, 0)); g.rotate(side * turn); fill(oval(-3.5, -1.6, 7, 3.2), '#fff'); fill(oval(-2.6, -1, 5.2, 2), 'rgba(7,43,79,.6)');
    g.restore();
  }
  function badge(code, x, y, size = 1) {
    g.save(); g.translate(x, y); g.scale(size, size);
    if (code.includes('*')) {
      fill(dot(0, 1.5, 11.5), '#a86a00'); fill(dot(0, 0, 11), down(-11, 11, '#ffe98a', '#ffb41f'));
      const key = oval(-6.5, -3, 6, 6); key.addPath(path('M-.5,0H7.5M6.3,0V4M3,0V3')); line(key, INK, 2.4);
    } else if (code.includes('^')) {
      fill(dot(0, 1.5, 14), '#7a1746'); fill(dot(0, 0, 13.5), down(-13.5, 13.5, '#ff9ccb', '#e8418c'));
      for (const side of [-1, 1]) { g.save(); g.translate(side * 5, 2); g.rotate(side * -0.314); const p = path('M-4,-5H4L2.8,5H-2.8Z'); fill(p, SUN); line(p, '#fff', 1.8); g.restore(); }
    } else if (rules.rushOf(code) >= 0) {
      fill(box(-13, -9.5, 26, 23, 5), 'rgba(3,21,43,.4)'); fill(box(-13.5, -12, 27, 23.5, 5.5), '#fff'); fill(box(-12, -10.5, 24, 20.5, 4), down(-10.5, 10, '#f9be62', '#c46f16'));
      outlined(String(rules.rushOf(code)), 16, 0, 0);
    }
    g.restore();
  }
  function outlined(s, size, x, y) { for (const [dx, dy] of [[-1.2, 0], [1.2, 0], [0, -1.2], [0, 1.2]]) write(s, size, INK, x + dx, y + dy); write(s, size, '#fff', x, y); }
  function sleepy(count, x, y, scale) {
    g.save(); g.translate(x, y); g.scale(scale, scale);
    fill(box(-31, -17, 62, 34, 13), '#35245c'); line(path('M-22,-4Q-18,2 -14,-4M-9,-4Q-5,2 -1,-4'), '#e4d9ff', 2.5); line(dot(-11.5, 6, 2.5), '#e4d9ff', 1.8); write(String(count), 21, '#e4d9ff', 14, 0);
    g.restore();
  }
  function queue(i) {
    const col = L.cups[i], first = S.gi[i] + 1, waiting = Math.max(0, col.length - first), x = l.cupX(i, L.cups.length);
    const top = l.queueTop + (col[S.gi[i]]?.includes('+') ? 7 : 0), fit = Math.max(1, Math.floor((l.height - l.queueTop - 2) / 32)), shown = waiting > fit ? fit - 1 : waiting;
    for (let k = 0; k < shown; k++) {
      const code = col[first + k], big = code.includes('+'), any = code.includes('#'), covered = code.includes('?'), kinds = rules.fruits(code), sleep = rules.sleepLeft(code, L, S);
      const w = (k ? 50 : 54) + (big ? 10 : 0), h = k ? 26 : 30, y = top + (k + moves.rise[i]) * 32, p = glassShape(x, y + 2.5, w, h - 2.5, { dip: 8 }), c = covered ? '8d4ae0' : juiceOf(kinds);
      fill(glassShape(x, y + 4.5, w + 3, h - 1, { dip: 8 }), fade('072b4f', 0.25));
      fill(p, over(x - w / 2, x + w / 2, [0, '#' + mix(c, '000000', 0.12)], [0.2, '#' + mix(c, 'ffffff', 0.32)], [0.5, '#' + c], [1, '#' + mix(c, '000000', 0.2)]));
      if (any) fill(p, rainbow(x, w, 1));
      inside(p, () => fill(box(x - w, y + h - 4.5, 2 * w, 6, 0), white(0.4)));
      const face = oval(x - w / 2, y - 1.5, w, 8);
      fill(face, down(y - 1.5, y + 6.5, '#' + mix(c, '000000', 0.05), '#' + mix(c, 'ffffff', 0.5)));
      line(path(`M${x - w * 0.385},${y + 9}L${x - w * 0.345},${y + h - 9}`), white(0.8), 2.6);
      line(glassShape(x, y + 2.5, w, h - 2.5, { dip: 8, open: true }), white(0.85), 1.8); line(face, white(0.9), 1.6);
      const m = y + h / 2 + 2;
      if (big) { handle(x + w / 2 - 2, y + 5, 9, h - 11, 3.5); write('12', 17, INK, x + 13, m); }
      if (any) outlined('Any', 15, x, m); else if (covered) write('?', 18, '#fff', x, m + 1);
      else [...kinds].forEach((f, j) => { const three = kinds.length === 3, fx = x + (j - (kinds.length - 1) / 2) * (three ? 13.5 : 18) - (big || sleep > 0 ? 9 : 0); fill(dot(fx, m, three ? 7.5 : 9.5), INK); fruit(f, fx, m, three ? 5.4 : 7); });
      if (sleep > 0) sleepy(sleep, x + 24, y + h / 2, 0.67);
      badge(code, x + 31, y + h / 2);
    }
    if (waiting > shown) { const y = top + shown * 32 + 14; fill(box(x - 25, y - 11, 50, 22, 11), fade('072b4f', 0.85)); write(`${waiting - shown} more`, 12, '#fff', x, y); }
  }
  function front(i) {
    const col = L.cups[i], code = col[S.gi[i]], n = L.cups.length, x = l.cupX(i, n);
    if (!col.length) return;
    if (!code) { // a coaster with a tick, where every glass has been served
      const y = l.glassTop + GLASS - 10;
      fill(oval(x - 32, y - 3, 64, 18), fade('072b4f', 0.3)); fill(oval(x - 32, y - 5.5, 64, 18), '#a9641c'); fill(oval(x - 32, y - 8, 64, 18), down(y - 8, y + 10, '#ffe2a8', '#e9a94c'));
      ball(x, y - 15, 12, '7edb4f', '23891f'); line(path(`M${x - 5},${y - 15}L${x - 1.5},${y - 11}L${x + 5.5},${y - 19.5}`), '#fff', 3.2); return;
    }
    const big = code.includes('+'), [w, h] = big ? jug() : [74, GLASS], y = l.glassTop + moves.rise[i] * 60, full = S.rest[i] > 0, waits = rules.waits(L, S, i), need = S.need[i], any = code.includes('#') && Object.keys(need).length > 1;
    const kinds = any ? '' : code.includes('#') ? Object.keys(need).join('') : rules.fruits(code), size = big ? 12 : 6, pile = moves.pile[i], inAir = moves.flights.filter(f => f.to === i).length;
    g.save();
    if (full && !calm) { const k = 1 + 0.05 * Math.sin(t * 1000 / 60); g.translate(x, y + h); g.scale(k, 2 - k); g.translate(-x, -y - h); }
    fill(glassShape(x, y + 3, w + 5, h + 3, { big }), fade('072b4f', 0.28));
    if (big) handle(x + w * 0.47, y + 18, n === 4 ? 12 : 17, 50, 7);
    if (any) fill(glassShape(x, y, w, h, { big }), rainbow(x, w, 0.75));
    const blend = !full ? 0 : calm ? 1 : clamp((t - moves.filled[i]) / 0.45), whole = !waits && blend < 1, lying = whole ? pile.slice(0, full ? size : pile.length - inAir) : [], r = big ? 9 : 9.5, per = big ? 3 : 2;
    const seat = j => [x + (j % per - (per - 1) / 2) * (2 * r + 1) + ((j / per | 0) % 2 ? 2 : -2), y + h - (S.rush[i] >= 0 && !full ? 24 : 12) - r - (j / per | 0) * (2 * r - 3)];
    const since = t - moves.landed[i], knock = calm || since < 0 ? 0 : 0.09 * Math.exp(-since * 9) * Math.sin(since * 38), side = (i + S.gi[i]) % 2 ? -1 : 1, lean = k => [0.185, 0.15, 0.22, 0.165, 0.205][(k * 3 + i) % 5];
    const e = clamp(since / 0.3), now = full ? size : lying.length, tilt = lean(Math.max(0, now - 1)) + (lean(now) - lean(Math.max(0, now - 1))) * e * e * (3 - 2 * e);
    const turn = side * (tilt + knock) + (blend > 0 && blend < 1 ? 0.1 * Math.sin(blend * 3 * Math.PI) : 0);
    straw(x + side * 13, y + h - 12, turn, h - 5, side, 1.83 - tilt, L.cups.length === 4 ? 8 : 15); // out over the rim, where it bends away from the belt
    inside(glassShape(x, y, w, h, { big }), () => { g.translate(x + side * 13, y + h - 12); g.rotate(turn); fill(box(-3.5, -(h - 5), 7, h - 5, 0), fade('8fc1ec', 0.2)); }); // cooler and quieter through the glass
    if (!blend) lying.forEach((f, j) => fruit(f, ...seat(j), r));
    const juice = kinds ? juiceOf(kinds) : 'ffffff';
    tumbler(x, y, full || waits ? [[full ? blend : 1, juice]] : [], big);
    if (blend > 0 && blend < 1) inside(glassShape(x, y, w - 8, h - 6, { big }), () => {
      const top = y + h - 9 - blend * (JUICE + h - GLASS);
      lying.forEach((f, j) => { const [px, py] = seat(j), turn = blend * 3 * Math.PI + j * 1.1 + (px < x ? Math.PI : 0); fruit(f, x + (Math.abs(px - x) + 9 * blend) * Math.cos(turn), py + (top + 2 - py) * blend, r * (1 - blend * blend)); });
      fill(oval(x - 3 - 12 * (1 - blend), top - 2, 6 + 24 * (1 - blend), 7), fade(mix(juice, '000000', 0.3), 1 - blend));
    });
    g.restore();
    if (full) return;
    if (waits) { fill(box(x - 33, y + h / 2 - 13, 66, 28, 14), fade('072b4f', 0.91)); write('Waiting', 15.5, '#fff', x, y + h / 2 + 1); badge(code, x + 33, y + h - 14, 1.15); return; }
    if (S.sleep[i] > 0) { sleepy(S.sleep[i], x, y + h / 2, 1); return; }
    if (any) { fill(box(x - 27, y + h / 2 - 15, 54, 30, 15), fade('072b4f', 0.91)); write('Any', 19, '#fff', x, y + h / 2); return; }
    const count = kinds.length, step = count === 3 ? 16 : 30, ten = count === 1 && need[kinds] > 9, wide = count === 1 ? (ten ? 60 : 50) : step * (count - 1) + (count === 3 ? 20 : 25), m = y + (count === 1 ? 15 : 21), sx = x - side * (count === 3 ? 7 : 5);
    fill(box(sx - wide / 2, m - (count === 1 ? 14 : 22), wide, count === 1 ? 28 : 44, 14), fade('072b4f', 0.91));
    if (count === 2) write('+', 17, '#fff', sx, m - 9);
    [...kinds].forEach((f, j) => {
      const fx = count === 1 ? sx - (ten ? 15 : 11) : sx + (j - (count - 1) / 2) * step, fy = count === 1 ? m : m - 9, nx = count === 1 ? sx + 11 : fx, ny = count === 1 ? m : m + 11.5;
      if ('BG'.includes(f)) { const q = count === 3 ? 9.5 : 13; fill(dot(fx, fy, q), glow(fx, fy, q * 0.45, q, white(0.75), white(0))); }
      fruit(f, fx, fy, count === 3 ? 6.7 : 9);
      if (need[f]) write(String(need[f]), count === 1 ? 18 : 17, '#fff', nx, ny); else line(path(`M${nx - 6},${ny}L${nx - 2},${ny + 5}L${nx + 6},${ny - 5}`), SUN, 3.5);
    });
    if (/[*^]/.test(code)) badge(code, x + 33, y + h - 14, 1.15);
    if (S.rush[i] >= 0) {
      g.save(); g.translate(x, y + h - 10); const k = 1 + (calm || S.rush[i] > 1 ? 0 : 0.07 * Math.sin(t * 1000 / 110)); g.scale(k, k);
      fill(box(-37, -12, 74, 24, 8), down(-12, 12, '#ffe3a1', '#b8641a')); fill(box(-34.5, -9.5, 69, 19, 6), down(-9.5, 9.5, '#d93a2e', '#a81e17'));
      write(`${S.rush[i]} ${S.rush[i] === 1 ? 'crate' : 'crates'}`, 14.5, '#fff', 0, 0); g.restore();
    }
  }

  // ---- Crates and funnels ----
  const crateHeight = () => l.crate;
  function shy(x, y, w, h, seed) { // somebody's in there
    const hole = box(x - w / 2 + 5, y + 4, w - 10, h - 10, 6), m = y + h / 2 - 1.5, r = Math.min(4.6, h * 0.135), now = calm ? 0 : t;
    inside(hole, () => {
      fill(hole, down(y, y + h, '#1e0b02', '#4a2208'));
      for (let i = 0; i < 3; i++) {
        const n = seed + i * 5, cx = x + (i - 1) * 20.5, cy = m + (i === 1 ? -1.5 : 0.5) + Math.sin(now * 1.7 + n) * 0.7, shut = (now + n * 1.37) % (3.4 + n % 3 * 0.6) < 0.13 && now, look = Math.sin(Math.floor(now * 0.6 + n) * 2.4) * r * 0.38;
        fill(oval(cx - 10.5, cy - r * 1.4, 21, h), 'rgba(122,66,26,.6)');
        for (const side of [-1, 1]) {
          const ex = cx + side * r * 1.12;
          if (shut) { line(path(`M${ex - r * 0.8},${cy}Q${ex},${cy + r * 0.8} ${ex + r * 0.8},${cy}`), '#fff', 1.6); continue; }
          fill(oval(ex - r, cy - r * 1.18, r * 2, r * 2.36), '#fff'); fill(dot(ex + look, cy + r * 0.12, r * 0.62), '#1b0e1f'); fill(dot(ex + look - r * 0.2, cy - r * 0.13, r * 0.22), '#fff');
        }
      }
    });
    line(hole, '#8a430d', 1.2); ball(x + w / 2 - 2, y + 3, 8, 'ff7a62', 'b3150f'); write('?', 12, '#fff', x + w / 2 - 2, y + 3.2);
  }
  function frost(x, y, w, h, ice, seed) {
    const left = x - w / 2 - 1.5, top = y - 1.5, wide = w + 3, tall = h + 2, block = box(left, top, wide, tall, 8), s = g.createLinearGradient(left, top, left + wide, top + tall);
    s.addColorStop(0, 'rgba(228,249,255,.62)'); s.addColorStop(0.5, 'rgba(143,220,255,.3)'); s.addColorStop(1, 'rgba(47,156,240,.55)'); fill(block, s);
    inside(block, () => { line(block, 'rgba(234,251,255,.45)', 9); line(block, 'rgba(234,251,255,.6)', 5); fill(path(`M${left + 13},${top + tall}L${left + 24},${top}H${left + 33}L${left + 22},${top + tall}Z`), down(top, top + tall, white(0.65), white(0.1))); });
    line(block, down(top, top + tall, '#fff', '#bfebff'), 2);
    for (let i = 0; i < 6; i++) { const r = 3.2 + 2.6 * odd(i, seed + 3), ax = left + 6 + i * 8.6; fill(oval(ax - r * 1.5, top + 0.8 - r * 0.75, r * 3, r * 1.7), down(top - r, top + r, '#fff', '#d3f1ff')); }
    for (let i = 0; i < 5; i++) { const long = 4.5 + 6 * odd(i, seed + 9), half = 1.8 + 1.1 * odd(i, seed + 5), at = left + 9 + i * 9.5; fill(path(`M${at - half},${top + tall - 1}Q${at - half * 0.5},${top + tall + long * 0.4} ${at},${top + tall + long}Q${at + half * 0.5},${top + tall + long * 0.4} ${at + half},${top + tall - 1}Z`), down(top + tall, top + tall + long, '#fff', 'rgba(143,216,255,.9)')); }
    const cx = x + w / 2 - 9, cy = y + 3;
    fill(box(cx - 16, cy - 6.5, 32, 17, 8.5), 'rgba(3,21,43,.35)'); fill(box(cx - 17.2, cy - 9.7, 34.4, 19.4, 9.7), '#fff'); fill(box(cx - 16, cy - 8.5, 32, 17, 8.5), down(cy - 8.5, cy + 8.5, '#2c8bea', '#0a3f8f'));
    for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3 + Math.PI / 6, dx = Math.cos(a) * 4.6, dy = Math.sin(a) * 4.6; line(path(`M${cx - 7 - dx},${cy - dy}L${cx - 7 + dx},${cy + dy}`), '#fff', 1.5); }
    write(String(ice), 14, '#fff', cx + 6, cy);
  }
  function crate(code, x, y, h, isFront, seed) {
    const w = 74, kinds = rules.holds(code, S), ice = rules.frozen(S, code), locked = code.includes('!') && !rules.unlocked(L, S);
    fill(box(x - w / 2, y + 3, w, h, 8), 'rgba(3,21,43,.4)'); fill(box(x - w / 2, y, w, h - 1, 8), down(y, y + h, '#ffe3a1', '#9a4a0c')); fill(box(x - w / 2 + 1.5, y + 1.5, w - 3, h - 5, 7), down(y, y + h, '#ffc45e', '#ee8a24'));
    if (code.includes('?') && !isFront) { shy(x, y, w, h, seed); return; }
    const hole = box(x - w / 2 + 6, y + 5, w - 12, h - 12, 5), party = kinds.length === 3, rows = [kinds[0], kinds.at(-1)], r = Math.min(10.5, h * 0.285), tint = f => '#' + TINT[KINDS.indexOf(f)];
    inside(hole, () => {
      if (party) [...kinds].forEach((f, j) => fill(box(x - w / 2 + j * w / 3, y, w / 3 + 0.5, h, 0), tint(f))); else rows.forEach((f, i) => fill(box(x - w / 2, y + i * (h / 2 - 1), w, h / 2, 0), tint(f)));
      fill(hole, down(y + 5, y + h * 0.7, 'rgba(0,0,0,.25)', 'rgba(0,0,0,0)'));
    });
    for (const s of [-1, 1]) fill(dot(x + s * (w / 2 - 3.6), y + h / 2 - 1, 1.1), '#7a4a1e');
    rows.forEach((f, i) => { for (let j = -1; j <= 1; j++) {
      const who = seed * 6 + i * 3 + j + 6, beat = (t + who * 53 % 97 * 0.37) % (22 + who * 37 % 11 * 0.3) / 0.32, hop = isFront && !ice && !calm && beat < 1 ? 3.5 * Math.sin(Math.PI * beat) : 0;
      fruit(party ? kinds[j + 1] : f, x + j * 19 + (i - 0.5) * 9.5, y + h / 2 - 1.5 + (i - 0.5) * h * 0.4 - hop, r);
    } });
    if (locked) {
      fill(box(x - w / 2, y, w, h - 1, 9), 'rgba(18,48,92,.34)');
      const m = y + h / 2 - 1, k = clamp(h / 42, 0.5, 1), size = Math.min(34, h * 0.88);
      for (const side of [-1, 1]) for (let i = 0; i < (5 / k | 0); i++) { const far = 7 + i * 7.2 * k, flat = i % 2 === 0, tall = flat ? 7 * k : 2.8 * k, ring = box(x + side * far - 5.2 * k, m + 2.2 * Math.sin(far / 37 * Math.PI) - tall / 2, 10.4 * k, tall, 3.5 * k); line(ring, '#4a5a6b', 3.2 * k); line(ring, '#c9d6e2', 1.8 * k); }
      if (art.padlock.complete) g.drawImage(art.padlock, x - size / 2, y + (h - size) / 2 - 1, size, size);
    }
    if (ice) frost(x, y, w, h, ice, seed); else if (isFront) line(box(x - w / 2 - 1, y - 1, w + 2, h + 1, 10), '#fff', 3);
    if (code.includes('/')) {
      const next = code.split('/').find(f => f !== kinds), cx = x + w / 2 - 5, cy = y + 6, turn = calm ? 0 : t * 0.63;
      fill(dot(cx, cy + 2.5, 16), glow(cx, cy + 2.5, 10, 16, 'rgba(3,21,43,.6)', 'rgba(3,21,43,0)')); fill(dot(cx, cy, 14.4), down(cy - 14, cy + 14, '#fff6cf', '#c07a0c')); fill(dot(cx, cy, 13), down(cy - 13, cy + 13, '#ffd65a', '#ffefa8')); fill(dot(cx, cy, 7.9), '#fff6dc');
      for (const a of [0.35 + turn, 3.49 + turn]) { const p = new Path2D(); p.arc(cx, cy, 10.4, a, a + 2.06); line(p, '#4a1f00', 2.8); const q = a + 2.2, at = (d, b) => `${cx + d * Math.cos(b)},${cy + d * Math.sin(b)}`; fill(path(`M${at(10.4, q + 0.32)}L${at(7, q - 0.12)}L${at(13.8, q - 0.12)}Z`), '#4a1f00'); }
      fruit(next, cx, cy, 6.2);
    }
  }
  const LANES = [0, -14.5, 14.5];
  // Five lanes are drawn a little smaller, from the belt up, so they fit side by side.
  const sized = (c, draw) => { const n = L.crates.length, x = l.crateX(c, n), y = l.beltY - 12; g.save(); if (n > 4) { g.translate(x, y); g.scale(0.86, 0.86); g.translate(-x, -y); } draw(); g.restore(); };
  function column(c) {
    const x = l.crateX(c, L.crates.length), stack = L.crates[c], first = S.ci[c], h = crateHeight(), y = l.beltY, m = y - 38, poured = S.pour[c], gone = first * 6 - poured.length;
    const since = t - moves.shake[c], wobble = since < 0.3 ? Math.sin(since * 1000 / 18) * 4 : 0;
    for (let j = stack.length - 1; j >= first; j--) crate(stack[j], x + (j === first ? wobble : 0), y - 48 - (j - first + 1 + moves.slide[c]) * (h + 3), h, j === first, c * 7 + j * 3);
    const settle = calm ? 0 : Math.max(0, 1 - (t - moves.dropped[c]) / 0.14) ** 2, entering = calm ? 0 : Math.max(0, 1 - (t - moves.tapped[c]) / 0.18) ** 2;
    const across = over(x - 28, x + 28, [0, '#5f6870'], [0.14, '#98a1a9'], [0.34, '#d3d9de'], [0.55, '#aab2b9'], [0.8, '#858e96'], [1, '#565f67']), edge = '#4c565f', mouth = oval(x - 28, m - 5.5, 56, 11);
    fill(mouth, down(m - 5.5, m + 5.5, '#232a31', '#6b757e')); line(mouth, edge, 3.8); line(mouth, across, 2.6);
    inside(path(`M${x - 28},${y - 60}H${x + 28}V${m}Q${x + 23.5},${y - 33} ${x + 22},${y - 24}V${y - 12}H${x - 22}V${y - 24}Q${x - 23.5},${y - 33} ${x - 28},${m}Z`), () => { for (let j = Math.min(9, poured.length) - 1; j >= 0; j--) fruit(poured[j], x + LANES[(gone + j) % 3], y - 24 - ((j / 3 | 0) + (j % 3 === 2 ? settle : 0) + (j >= poured.length - 6 ? 3 * entering : 0)) * 14, 8); });
    const wall = path(`M${x - 28},${m}A28,5.5 0 0 0 ${x + 28},${m}Q${x + 23.5},${y - 33} ${x + 22.5},${y - 24}V${y - 12}H${x - 22.5}V${y - 24}Q${x - 23.5},${y - 33} ${x - 28},${m}Z`), rim = path(`M${x - 28},${m}A28,5.5 0 0 0 ${x + 28},${m}`);
    fill(wall, across);
    inside(wall, () => {
      for (let k = 0; k < 12; k++) fill(box(x - 33, m + 1.5 + k * 2.4, 66, 0.5, 0), k % 2 ? 'rgba(58,68,77,.16)' : white(0.16));
      fill(box(x - 33, m, 66, 16, 0), down(m + 5, m + 15, 'rgba(35,42,49,.4)', 'rgba(35,42,49,0)')); fill(box(x - 26, y - 24, 52, 12, 0), down(y - 24, y - 12, 'rgba(3,11,23,0)', 'rgba(3,11,23,.62)'));
    });
    line(wall, edge, 1); line(rim, edge, 3.8); line(rim, across, 2.6);
    fill(box(x - 28.5, y - 14.6, 57, 3.2, 1.6), '#' + mix('ffbe55', '000000', 0.12)); fill(box(x - 27.5, y - 14.6, 55, 1.1, 0.55), 'rgba(255,239,196,.7)');
    const left = rules.shutFor(L, S, c);
    if (left) { // a steel lid, and how many glasses it's waiting for
      fill(oval(x - 31, m - 5, 62, 15), '#3e4850'); fill(oval(x - 31, m - 8, 62, 15), across); line(oval(x - 31, m - 8, 62, 15), edge, 1.2);
      fill(box(x - 27, m + 7, 54, 22, 11), '#072b4f'); line(box(x - 27, m + 7, 54, 22, 11), '#fff', 1.6);
      const cup = path(`M${x - 18},${m + 11}H${x - 4}L${x - 6.5},${m + 25}H${x - 15.5}Z`); fill(cup, '#ffb020'); line(cup, '#fff', 1.5); outlined(String(left), 18, x + 11, m + 18);
    }
  }
  function sticky() { // juice between two crates that open together
    const h = crateHeight();
    for (const [mark, c] of [['&', 'ff1470'], ['=', '7a2bff']]) {
      const ends = L.crates.flatMap((col, x) => col.flatMap((k, y) => k.includes(mark) && y >= S.ci[x] ? [[l.crateX(x, L.crates.length), l.beltY - 48 - (y - S.ci[x] + 1 + moves.slide[x]) * (h + 3) + h / 2]] : []));
      if (ends.length < 2) continue;
      const [[x0, y0], [x1, y1]] = ends, a = x0 + 33, b = x1 - 33, sag = (calm ? 6 : 6 + Math.sin(t * 1.8) * 1.5) + Math.abs(y1 - y0) * 0.1, k = Math.min(1, h / 40), mid = (a + b) / 2, my = (y0 + y1) / 2 + sag;
      const goo = path(`M${a - 4},${y0 - 11 * k}C${a + 8},${y0 - 9 * k} ${mid - 8},${my - 6 * k} ${mid},${my - 5 * k}S${b - 8},${y1 - 9 * k} ${b + 4},${y1 - 11 * k}V${y1 + 11 * k}C${b - 8},${y1 + 10 * k} ${mid + 8},${my + 7 * k} ${mid},${my + 6 * k}S${a + 8},${y0 + 10 * k} ${a - 4},${y0 + 11 * k}Z`);
      line(goo, 'rgba(3,21,43,.35)', 3); fill(goo, down(Math.min(y0, y1) - 11, Math.max(y0, y1) + 14, '#' + mix(c, 'ffffff', 0.35), '#' + c, '#' + mix(c, '000000', 0.25))); line(goo, white(0.35), 1);
      line(path(`M${a},${y0 - 6 * k}Q${mid - 4},${my - 3 * k} ${b},${y1 - 6 * k}`), white(0.7), 2);
    }
  }

  // ---- What's in the air ----
  function air() {
    for (const q of moves.flights) { const k = clamp((t - q.at) / 0.17), [px, py] = l.point(rules.BOT[L.cups.length][q.to]), ex = l.cupX(q.to, L.cups.length), ey = l.glassTop + 32; fruit(q.f, px + (ex - px) * k, py + (ey - py) * k * k, 12 - 3 * k); }
    for (const q of moves.sprays) {
      const k = (t - q.at) / q.long; if (k < 0 || k > 1) continue;
      for (let i = 0; i < q.n; i++) { const a = -Math.PI / 2 + (i - (q.n - 1) / 2) / (q.n / 2) * q.fan, v = q.force * (0.7 + odd(i, 3) * 0.7), vx = Math.cos(a) * v, vy = Math.sin(a) * v * 1.7; drop(q.x + vx * k, q.y + vy * k + 230 * k * k, 1 + (q.size + i % 3 * 1.4) * (1 - k), vx, vy + 460 * k, i % 6 ? q.c : 'ffffff'); }
    }
    for (const q of moves.served) {
      const k0 = clamp((t - q.at) / 0.6), k = k0 * k0 * (3 - 2 * k0), x0 = l.cupX(q.g, L.cups.length), y0 = l.glassTop + 42, size = 1 - 0.55 * k;
      g.save(); g.translate(x0 + (330 - x0) * k, y0 + (-90 - y0) * k - 50 * Math.sin(Math.PI * k0)); g.rotate(0.5 * Math.sin(Math.PI * k0)); g.scale(size, size);
      if (q.big) handle(jug()[0] * 0.47, -GLASS / 2 + 18, 17, 50, 7);
      tumbler(0, -GLASS / 2, [[1, q.c]], q.big); straw(12, -GLASS / 2 + 22, 0.25, 42, 1, 1.6, 11); g.restore();
    }
  }

  return {
    begin,
    shift() { moves.born.unshift(moves.born.pop()); moves.chute.unshift(moves.chute.pop()); },
    /** The rules say what happened; this remembers it long enough to draw it. */
    on(event, i, value) {
      if (event === 'drop') { moves.born[value] = t; moves.dropped[i] = t; moves.chute[value] = l.crateX(i, L.crates.length) + LANES[(S.ci[i] * 6 - S.pour[i].length - 1) % 3]; }
      if (event === 'fall') { moves.pile[i].push(value); moves.flights.push({ f: value, to: i, at: t }); if (!calm) moves.sprays.push({ x: l.cupX(i, L.cups.length), y: l.glassTop + 50, at: t + 0.15, long: 0.38, n: 6, fan: 1.1, force: 60, size: 2, c: colorOf(value) }); }
      if (event === 'full') for (let g2 = 0; g2 < L.cups.length; g2++) if (S.rest[g2] === rules.REST) { moves.filled[g2] = t; if (!calm) moves.sprays.push({ x: l.cupX(g2, L.cups.length), y: l.glassTop + 10, at: t + 0.2, long: 0.5, n: 18, fan: 1.15, force: 78, size: 3.5, c: juiceOf(new Set(moves.pile[g2])) }); }
      if (event === 'next') { if (!calm) moves.served.push({ g: i, at: t, big: L.cups[i][S.gi[i] - 1].includes('+'), c: juiceOf(new Set(moves.pile[i])) }); moves.pile[i] = []; moves.rise[i] = calm ? 0 : 1; }
    },
    opened(columns) { for (const c of columns) { moves.tapped[c] = t; if (!calm) moves.slide[c] = 1; const f = S.pour[c].at(-1); if (!calm) moves.sprays.push({ x: l.crateX(c, L.crates.length), y: l.beltY - 40, at: t, long: 0.5, n: 14, fan: 1.3, force: 80, size: 2.5, c: colorOf(f) }); } },
    refuse(c) { if (!calm) moves.shake[c] = t; },
    /** Returns where the front crates are, so the real buttons can sit over them. */
    size() {
      const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(3, devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); l = layout(w, h, Math.max(...L.crates.map(c => c.length))); l.dpr = dpr;
      const tall = crateHeight();
      return { scale: l.scale, middle: l.middle * l.scale, crates: L.crates.map((_, c) => ({ x: l.inset + l.crateX(c, L.crates.length) * l.scale, top: (l.beltY - 48 - tall - 3) * l.scale, bottom: (l.beltY - 14) * l.scale })) };
    },
    paint(now, fraction, still) {
      const dt = Math.min(0.1, Math.max(0, now - (t ?? now))); t = now; calm = still;
      for (const list of [moves.slide, moves.rise]) list.forEach((v, i) => { list[i] = v < 0.004 ? 0 : v * Math.exp(-dt / 0.07); });
      moves.flights = moves.flights.filter(q => { if (t - q.at < 0.17) return true; moves.landed[q.to] = t; return false; });
      moves.sprays = moves.sprays.filter(q => t - q.at < q.long); moves.served = moves.served.filter(q => t - q.at < 0.6);
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
      g.setTransform(l.dpr * l.scale, 0, 0, l.dpr * l.scale, l.inset * l.dpr, 0);
      belt(fraction);
      L.cups.forEach((_, i) => { queue(i); front(i); });
      L.crates.forEach((_, c) => sized(c, () => { const x = l.crateX(c, L.crates.length), y = l.beltY; fill(box(x - 29, y - 23, 58, 10.5, 5), down(y - 23, y - 12.5, '#020912', '#041225')); }));
      S.belt.forEach((f, i) => {
        if (!f) return;
        const [x, y] = l.point(i + fraction), a = calm ? 1 : clamp((t - moves.born[i]) / 0.15), k = a * a, from = moves.chute[i] ?? x, sy = l.beltY - 19;
        fill(oval(x - 11, y + 6, 22, 9), glow(x, y + 10.5, 2, 11, `rgba(0,0,0,${0.6 * a})`, 'rgba(0,0,0,0)'));
        if (a < 1) inside(box(x - 60, l.beltY - 12 - 75 * Math.max(0, k - 0.6), 120, 90, 0), () => fruit(f, from + (x - from) * k, sy + (y - sy) * k, 8 + 4 * k)); // only what's come out of the throat
        else fruit(f, x, y, 12);
      });
      L.crates.forEach((_, c) => sized(c, () => column(c))); sticky(); air();
    },
    get busy() { return moves.flights.length + moves.served.length + moves.sprays.length > 0; },
  };
}

/** The striped awning over the top of the screen. */
function awning(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(3, devicePixelRatio || 1), g = canvas.getContext('2d'), n = Math.round(w / 34), s = w / n;
  canvas.width = w * dpr; canvas.height = h * dpr; g.scale(dpr, dpr);
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? ['#fff', '#fff8e6', '#e8d3a6'] : ['#ff7a66', '#ff4438', '#d92a22'], p = y => { const q = new Path2D(); q.roundRect(i * s, y - 40, s + 0.5, h + 36, [0, 0, s / 2, s / 2]); return q; }, f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, c[0]); f.addColorStop(0.45, c[1]); f.addColorStop(1, c[2]);
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fill(p(3.5)); g.fillStyle = f; g.fill(p(0)); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(i * s, 0, 2.5, h - s / 2 - 4);
  }
}
