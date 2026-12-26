// Zombie Defense art: everything is drawn in code. Light comes from the upper left.
const Art = (() => {
  const TW = 32, TH = 16, SS = 2; // half tile width and height; sprites are drawn at double size
  const mix = (a, b, t) => { const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), A = p(a), C = p(b); return '#' + A.map((v, i) => Math.round(v + (C[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const lite = (c, t = .2) => mix(c, '#fffbe8', t), dark = (c, t = .25) => mix(c, '#14202c', t);
  let g; // current drawing context
  const P = (a, b, z = 0) => [(a - b) * TW, (a + b) * TH - z];
  const poly = (pts, fill) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fillStyle = fill; g.fill(); };
  const line = (pts, c, w = 1) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(); };
  const oval = (x, y, rx, ry, c) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fillStyle = c; g.fill(); };
  // Box between two ground corners. Left face is lit, right face is in shade.
  function box(a0, b0, a1, b1, z0, z1, c, top) {
    poly([P(a0, b1, z0), P(a1, b1, z0), P(a1, b1, z1), P(a0, b1, z1)], c);
    poly([P(a1, b1, z0), P(a1, b0, z0), P(a1, b0, z1), P(a1, b1, z1)], dark(c, .3));
    poly([P(a0, b0, z1), P(a1, b0, z1), P(a1, b1, z1), P(a0, b1, z1)], top || lite(c, .3));
  }
  // Gable roof with its ridge along a. wall: colour of the gable end
  function gable(a0, b0, a1, b1, z, h, c, wall, o = .05) {
    a0 -= o; b0 -= o; a1 += o; b1 += o; const m = (b0 + b1) / 2;
    poly([P(a0, b0, z), P(a1, b0, z), P(a1, m, z + h), P(a0, m, z + h)], dark(c, .4)); poly([P(a1, b0 + o, z), P(a1, b1 - o, z), P(a1, m, z + h)], dark(wall, .3));
    poly([P(a0, b1, z), P(a1, b1, z), P(a1, m, z + h), P(a0, m, z + h)], c);
    for (let i = 1; i < 8; i++) { const a = a0 + (a1 - a0) * i / 8; line([P(a, b1, z), P(a, m, z + h)], dark(c, .22), .8); }
    line([P(a0, m, z + h), P(a1, m, z + h), P(a1, b1, z), P(a0, b1, z)], lite(c, .3), 1.3); line([P(a1, m, z + h), P(a1, b0, z)], dark(c, .5), 1.6);
  }
  const drum = (a, b, r, z0, z1, c) => {
    const [x, y] = P(a, b), R = r * TW * 1.35, gr = g.createLinearGradient(x - R, 0, x + R, 0); gr.addColorStop(0, lite(c, .1)); gr.addColorStop(.35, lite(c, .3)); gr.addColorStop(1, dark(c, .42));
    g.beginPath(); g.moveTo(x - R, y - z0); g.ellipse(x, y - z0, R, R * .5, 0, Math.PI, 0, true); g.lineTo(x + R, y - z1); g.lineTo(x - R, y - z1); g.closePath(); g.fillStyle = gr; g.fill(); oval(x, y - z1, R, R * .5, lite(c, .32));
  };
  const onL = (a, b, z, w, h, c) => poly([P(a, b, z), P(a + w, b, z), P(a + w, b, z + h), P(a, b, z + h)], c); // panel on a lit wall
  const onR = (a, b, z, w, h, c) => poly([P(a, b, z), P(a, b - w, z), P(a, b - w, z + h), P(a, b, z + h)], c); // panel on a shaded wall
  const pad = (a0, b0, a1, b1, c) => poly([P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)], c);
  const shadow = (a0, b0, a1, b1, l = .35) => poly([P(a0, b1), P(a1, b1), P(a1 + l, b1 - l * .3), P(a1 + l, b0 - l * .3), P(a1, b0)], '#14202c44');
  const HULL = '#e4e6dc', STEEL = '#8d9a9c', DARK = '#36434a', ORANGE = '#f47b20', PADC = '#a9aca0', GLASS = '#28434f', LIT = '#ffd87a', ROOF = '#40535c';
  // Slanted hazard stripes along a lit wall
  const hazard = (a, b, z, w, h, n = 5) => { onL(a, b, z, w, h, '#ffc52e'); for (let i = 0; i < n; i++) { const s = w / n, q = a + i * s; poly([P(q, b, z), P(q + s * .5, b, z), P(q + s, b, z + h), P(q + s * .5, b, z + h)], '#262d30'); } };

  const LINKS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]]; // the ways a fence can join, as seen on screen
  const DRAW = {
    home() {
      shadow(.12, .2, 1.86, 1.84, .5); pad(.04, .04, 1.96, 1.96, '#b9b8a4');
      // Water tank and mast at the back
      drum(.3, .3, .15, 0, 34, STEEL); line([P(1.75, .22, 0), P(1.75, .22, 74)], DARK, 2); for (const z of [52, 60, 68]) line([[P(1.75, .22, z)[0] - 6, P(1.75, .22, z)[1]], [P(1.75, .22, z)[0] + 6, P(1.75, .22, z)[1]]], STEEL, 1.4); oval(...P(1.75, .22, 76), 2.2, 2.2, '#ff5b3a');
      box(.2, .52, 1.62, 1.42, 0, 26, HULL); gable(.2, .52, 1.62, 1.42, 26, 28, ROOF, HULL, .07);
      // Solar panels on the sunny side of the roof
      for (let i = 0; i < 3; i++) { const a = .34 + i * .4, q = (u, v) => P(a + u * .33, 1.47 - v * .5, 26 + v * 28 + 1.5); poly([q(0, .2), q(1, .2), q(1, .85), q(0, .85)], '#1f4f86'); poly([q(0, .52), q(.5, .85), q(0, .85)], '#4f8fc9'); line([q(.5, .2), q(.5, .85)], '#a9cbe6', .8); line([q(0, .52), q(1, .52)], '#a9cbe6', .8); line([q(0, .2), q(1, .2), q(1, .85), q(0, .85), q(0, .2)], '#dfe7ea', 1); }
      // Windows, porch and front door
      for (const a of [.3, 1.26]) { onL(a, 1.42, 8, .24, 11, DARK); onL(a + .02, 1.42, 9, .2, 9, LIT); line([P(a + .12, 1.42, 9), P(a + .12, 1.42, 18)], DARK, 1.2); }
      for (const b of [1.28, .84]) { onR(1.62, b, 8, .22, 11, DARK); onR(1.62, b - .02, 9, .18, 9, '#e9b95a'); }
      onL(.8, 1.42, 0, .24, 19, ORANGE); oval(...P(1, 1.42, 9), 1.1, 1.1, '#fff');
      box(.64, 1.42, 1.18, 1.72, 0, 3, '#a9764a', '#c89468'); for (const a of [.67, 1.15]) line([P(a, 1.7, 3), P(a, 1.7, 20)], '#fbf8ea', 2); poly([P(.6, 1.42, 24), P(1.22, 1.42, 24), P(1.22, 1.76, 19), P(.6, 1.76, 19)], ROOF);
      // A little garden: this is somebody's home
      for (const [a, b] of [[.3, 1.7], [.42, 1.78], [1.44, 1.66], [1.6, 1.74]]) { const [x, y] = P(a, b); oval(x, y - 2, 5, 4, '#5a8f47'); oval(x - 1.5, y - 4, 1.4, 1.4, '#ffe07a'); oval(x + 2, y - 2, 1.3, 1.3, '#ff9f7a'); }
    },
    generator() {
      shadow(.12, .16, .86, .84); pad(.05, .05, .95, .95, PADC); box(.12, .2, .84, .82, 0, 22, ORANGE); for (let i = 0; i < 5; i++) onL(.18, .82, 5 + i * 3, .24, 1.4, dark(ORANGE, .5)); onR(.84, .72, 5, .38, 13, DARK); for (let i = 0; i < 3; i++) onR(.84, .7, 7 + i * 3.6, .34, 1.4, STEEL);
      const [x, y] = P(.62, .82, 13); poly([[x + 1, y - 7], [x - 5, y + 3], [x - .5, y + 2], [x - 2, y + 9], [x + 5, y - 1], [x + 1, y - .5]], '#fff6d0');
      drum(.3, .4, .09, 22, 42, DARK); drum(.62, .4, .14, 22, 27, STEEL);
    },
    logger() {
      shadow(.14, .1, .66, .6); pad(.05, .05, .95, .95, '#a08e68'); box(.12, .16, .72, .54, 0, 6, '#2a3338'); for (let i = 0; i < 5; i++) oval(...P(.19 + i * .115, .54, 3), 2.2, 2.4, STEEL);
      box(.16, .2, .5, .5, 6, 21, '#dfa92a'); onL(.22, .5, 11, .2, 8, GLASS); onR(.5, .46, 11, .2, 8, GLASS); box(.5, .22, .7, .48, 6, 13, '#dfa92a');
      line([P(.6, .35, 13), P(.72, .42, 36), P(.88, .62, 22)], '#dfa92a', 4); line([P(.72, .42, 36), P(.88, .62, 22)], '#a87c1a', 1.4); const [x, y] = P(.88, .62, 18); oval(x, y, 6, 6, '#d5dcdc'); for (let i = 0; i < 8; i++) line([[x + Math.cos(i * .785) * 5, y + Math.sin(i * .785) * 5], [x + Math.cos(i * .785) * 7.6, y + Math.sin(i * .785) * 7.6]], '#d5dcdc', 1.8); oval(x, y, 2, 2, DARK);
      for (const [a, b, z] of [[.18, .9, 0], [.18, .76, 0], [.18, .83, 5]]) { line([P(a, b, z + 3), P(a + .4, b, z + 3)], '#8a5b3a', 6); const [p, q] = P(a + .4, b, z + 3); oval(p, q, 3, 3, '#e6c48e'); oval(p, q, 1.2, 1.2, '#a87a48'); }
    },
    miner() {
      shadow(.16, .16, .8, .8); pad(.05, .05, .95, .95, '#97937f'); box(.1, .1, .44, .44, 0, 15, HULL); onL(.16, .44, 6, .18, 6, GLASS); hazard(.1, .44, 0, .34, 4);
      const top = P(.6, .6, 56); for (const [a, b] of [[.4, .4], [.84, .4], [.84, .84], [.4, .84]]) line([P(a, b), top], dark(STEEL, .15), 2.6); for (const t of [.3, .6]) { const q = (a, b) => { const p = P(a, b); return [p[0] + (top[0] - p[0]) * t, p[1] + (top[1] - p[1]) * t]; }; line([q(.4, .84), q(.84, .84), q(.84, .4)], STEEL, 1.6); }
      line([top, P(.6, .6, 2)], '#3a464b', 3.4); for (let i = 0; i < 5; i++) { const [x, y] = P(.6, .6, 6 + i * 5); line([[x - 3, y + 1], [x + 3, y - 1]], '#c5d0d0', 1.6); } box(.54, .54, .68, .68, 50, 59, ORANGE);
      for (const [a, b, r] of [[.2, .7, 6], [.28, .82, 5], [.14, .84, 4]]) { const [x, y] = P(a, b); oval(x, y - 3, r, r * .75, '#6d6260'); oval(x - 1, y - 5, r * .35, r * .25, '#ff9a4a'); }
    },
    bay() {
      shadow(.12, .12, 1.84, 1, .5); pad(.04, .04, 1.96, 1.96, PADC);
      // Curved hangar along a
      const a0 = .12, a1 = 1.84, m = .56, R = .46, H = 34, arc = t => [m + Math.cos(t) * R, Math.sin(t) * H]; for (let i = 9; i >= 0; i--) { const [b0, z0] = arc(i * .314), [b1, z1] = arc((i + 1) * .314); poly([P(a0, b0, z0), P(a1, b0, z0), P(a1, b1, z1), P(a0, b1, z1)], mix('#5d7178', '#e9efe9', Math.max(0, Math.sin(i * .314 + .75)))); }
      const end = []; for (let i = 0; i <= 12; i++) { const [b, z] = arc(i * .2618); end.push(P(a1, b, z)); } poly(end, '#73858a'); onR(a1, .9, 0, .68, 21, '#262f34'); for (let i = 1; i < 4; i++) onR(a1, .9, i * 5, .68, 1, '#46545a'); onR(a1, .86, 21, .6, 3, '#ffc52e'); line([P(.62, 1.02, 0), P(.62, .56, 34)], ORANGE, 4);
      // Charging pads in front
      for (const a of [.24, .84, 1.44]) { pad(a, 1.28, a + .42, 1.72, '#4b585d'); line([P(a, 1.28), P(a + .42, 1.28), P(a + .42, 1.72), P(a, 1.72), P(a, 1.28)], '#ffc52e', 1.6); const [x, y] = P(a + .21, 1.5); poly([[x + 1, y - 5], [x - 4, y + 1], [x, y + 1], [x - 1, y + 5], [x + 4, y - 1], [x, y - 1]], '#fff6d0'); }
    },
    turret(lv) { // the gun on top is drawn live, so that it can turn
      const h = 14 + lv * 3; shadow(.2, .2, .8, .8, .3); box(.12, .12, .88, .88, 0, 6, PADC); if (lv > 1) hazard(.12, .88, 0, .76, 5, 8); if (lv > 2) for (const [a, b] of [[.14, .74], [.74, .74], [.74, .14]]) box(a, b, a + .12, b + .12, 6, 14, STEEL);
      drum(.5, .5, .2, 6, h, DARK); for (let i = 1; i < lv; i++) { const [x, y] = P(.5, .5, 6 + i * 4); g.beginPath(); g.ellipse(x, y, 8.8, 4.4, 0, Math.PI, 0, true); g.strokeStyle = ORANGE; g.lineWidth = 2; g.stroke(); }
    },
    turretIcon() { DRAW.turret(1); gun(g, ...P(.5, .5, 17), .8, .45, 1); },
    // v: one bit for each neighbour the fence joins, in the order of LINKS. A lone piece gets a short panel each way
    // v 0 to 3: how far the crop has grown
    field(v) {
      pad(.05, .05, 1.95, 1.95, '#8a6644'); for (let i = 0; i < 9; i++) line([P(.12, .2 + i * .2), P(1.88, .2 + i * .2)], '#6f4f34', 2.4);
      if (v) for (let i = 0; i < 9; i++) for (let a = .16; a < 1.88; a += .11) { const [x, y] = P(a, .2 + i * .2), h = [0, 3, 6, 9][v], w = (i * 7 + a * 90) % 3 - 1; line([[x, y], [x + w * .5, y - h]], v > 2 ? '#c99a2e' : '#5f9440', 1.7); if (v > 1) oval(x + w * .5, y - h, 1.8, v > 2 ? 3 : 2.2, v > 2 ? '#f3cc4c' : '#83b84f'); }
      for (const [a, b] of [[.05, 1.95], [.68, 1.95], [1.32, 1.95], [1.95, 1.95], [1.95, 1.32], [1.95, .68], [1.95, .05]]) line([P(a, b), P(a, b, 7)], '#dfe3da', 2); line([P(.05, 1.95, 6), P(1.95, 1.95, 6), P(1.95, .05, 6)], '#dfe3da', 1.2);
    },
    greenhouse(v) {
      shadow(.12, .2, 1.86, 1.78, .5); pad(.05, .05, 1.95, 1.95, PADC); box(.16, .24, 1.84, 1.76, 0, 5, HULL, '#6f4f34');
      for (let i = 0; i < 6; i++) for (let a = .28; a < 1.8; a += .16) { const [x, y] = P(a, .4 + i * .24, 5), h = 2 + v * 2.4; oval(x, y - h, 3.4, 2 + v * .7, i % 2 ? '#4f9a48' : '#6fb558'); if (v > 2) oval(x + 1, y - h - 1, 1.5, 1.5, '#ff5b3a'); }
      const A = .16, Z = 1.84, F = 1.76, K = .24, M = 1, H = 20, R = 48, glass = '#bfe9ee48'; poly([P(A, F, 5), P(Z, F, 5), P(Z, F, H), P(A, F, H)], glass); poly([P(Z, F, 5), P(Z, K, 5), P(Z, K, H), P(Z, M, R), P(Z, F, H)], '#7fb9c680'); poly([P(A, F, H), P(Z, F, H), P(Z, M, R), P(A, M, R)], '#e2f8fa58');
      for (let i = 0; i <= 5; i++) { const a = A + (Z - A) * i / 5; line([P(a, F, 5), P(a, F, H), P(a, M, R)], '#f4f7f2', i % 5 ? 1.2 : 2.2); } for (const b of [K, M]) line([P(Z, b, 5), P(Z, b, b === M ? R : H)], '#dfe6e3', 1.8); line([P(A, F, H), P(Z, F, H), P(Z, M, R), P(A, M, R)], '#f4f7f2', 2); line([P(Z, M, R), P(Z, K, H)], '#dfe6e3', 2); line([P(A, F, 13.5), P(Z, F, 13.5)], '#f4f7f2', 1); line([P(.3, M, 42), P(1.7, M, 42)], '#ffb3e6', 2.6); onR(Z, 1.2, 5, .36, 15, ORANGE);
    },
    fence(v) {
      const c = [.5, .5], ends = LINKS.filter((_, i) => (v || 5) >> i & 1).map(([x, y]) => [.5 + x / 2, .5 + y / 2]);
      const span = ([a, b]) => {
        const q = (t, z) => P(.5 + (a - .5) * t, .5 + (b - .5) * t, z), lit = Math.abs(b - .5) < .01, base = lit ? '#b4b6aa' : '#7e858a', [x0, y0] = P(...c), [x1, y1] = P(a, b); line([[x0 + 5, y0 + 2], [x1 + 5, y1 + 2]], '#14202c38', 5);
        line([q(0, 2), q(1, 2)], dark(base, .35), 7); line([q(0, 5), q(1, 5)], base, 6); for (let i = 0; i < 4; i += 2) line([q(i / 4 + .06, 5), q(i / 4 + .2, 5)], '#ffc52e', 4);
        poly([q(0, 8), q(1, 8), q(1, 25), q(0, 25)], '#c9d3d238'); for (let i = 1; i < 5; i++) line([q(i / 5, 8), q(i / 5, 25)], '#93a1a3', .8); for (const z of [13, 19]) line([q(0, z), q(1, z)], '#93a1a3', .8); line([q(0, 25), q(1, 25)], '#dfe6e3', 2);
      };
      const back = e => e[0] + e[1] < 1; ends.filter(back).forEach(span); line([P(...c, 0), P(...c, 28)], '#4c585c', 4); line([P(...c, 2), P(...c, 27)], '#8d9a9c', 1.4); oval(...P(...c, 28.5), 2.6, 1.8, ORANGE); ends.filter(e => !back(e)).forEach(span);
    },
    pole() { shadow(.42, .42, .58, .58, .5); pad(.32, .32, .68, .68, PADC); line([P(.5, .5, 0), P(.5, .5, 58)], '#6b4f3a', 4); line([P(.5, .5, 2), P(.5, .5, 57)], '#93705a', 1.4); const [x, y] = P(.5, .5, 53); line([[x - 11, y + 2], [x + 11, y - 2]], '#6b4f3a', 3.4); for (const d of [-9, 0, 9]) { oval(x + d, y - 3 - d * .18, 2, 2.6, '#dff3f5'); } box(.44, .5, .58, .62, 30, 40, STEEL); },
    // v 0: traffic passes along b (the barrier runs along a). v 1: the other way round
    gate(v) {
      const f = (a0, b0, a1, b1, ...r) => v ? box(b0, a0, b1, a1, ...r) : box(a0, b0, a1, b1, ...r), q = (a, b, z) => v ? P(b, a, z) : P(a, b, z);
      pad(0, 0, 1, 1, '#3c464a'); shadow(.08, .3, .92, .7, .2); f(.02, .1, .2, .9, 0, 26, '#b4b6aa'); f(.8, .1, .98, .9, 0, 26, '#b4b6aa'); f(.02, .34, .98, .66, 24, 30, ORANGE); for (const z of [6, 12, 18]) line([q(.2, .5, z), q(.8, .5, z)], '#7fe3ff', 1.6);
      for (const a of [.11, .89]) oval(...q(a, .9, 29), 2.4, 2.4, '#b6ff9a');
    },
    tree(v) {
      const [x, y] = P(.5, .5), tall = [0, 5, -4, 3][v]; oval(x + 7, y + 1, 13, 5, '#14202c38'); line([[x, y], [x, y - 9]], '#5d4a3a', 4);
      if (v === 3) { line([[x, y - 6], [x - 1, y - 34]], '#6f6256', 3); for (const [a, b, c, d] of [[0, 14, -9, 22], [0, 18, 9, 27], [-1, 25, -7, 33], [-1, 28, 5, 36]]) line([[x + a, y - b], [x + c, y - d]], '#6f6256', 1.6); return; }
      for (let i = 0; i < 3; i++) { const Y = y - 6 - i * 10 - (i ? tall * .4 : 0), W = 14.5 - i * 3.6, H = 19 + tall * .3; g.beginPath(); g.moveTo(x - W, Y); g.quadraticCurveTo(x, Y + 6, x + W, Y); g.lineTo(x, Y - H); g.closePath(); g.fillStyle = ['#2b5a49', '#336751', '#3d7558'][i]; g.fill(); g.beginPath(); g.moveTo(x - W, Y); g.quadraticCurveTo(x - W * .4, Y + 3.5, x - W * .15, Y + 2.6); g.lineTo(x, Y - H); g.closePath(); g.fillStyle = ['#457a58', '#548b61', '#6a9f6c'][i]; g.fill(); }
    },
    rock(v) { const [x, y] = P(.5, .5), h = [38, 50, 30][v]; const L = [[x - 30, y + 2], [x - 17, y - h * .55], [x - 3, y - h], [x + 2, y + 14], [x - 12, y + 10]], R = [[x - 3, y - h], [x + 12, y - h * .66], [x + 30, y + 1], [x + 14, y + 9], [x + 2, y + 14]]; poly(L, '#a9a596'); poly(R, '#6b7078'); poly([[x - 17, y - h * .55], [x - 3, y - h], [x - 7, y - h * .35]], '#cfcabb'); poly([[x - 3, y - h], [x + 12, y - h * .66], [x + 3, y - h * .42]], '#878b91'); if (v === 1) { poly([[x - 10, y - h * .78], [x - 3, y - h], [x + 4, y - h * .84], [x - 1, y - h * .7], [x - 5, y - h * .76]], '#f4f6f2'); } },
    ore(v) { const [x, y] = P(.5, .5), h = [20, 26, 16][v]; oval(x + 6, y + 2, 20, 8, '#14202c38'); poly([[x - 20, y + 1], [x - 13, y - h * .6], [x - 3, y - h], [x + 1, y + 9], [x - 8, y + 6]], '#7d6f69'); poly([[x - 3, y - h], [x + 10, y - h * .7], [x + 19, y - 1], [x + 9, y + 6], [x + 1, y + 9]], '#51494e'); for (const p of [[[-15, -4], [-9, -9], [-7, -3], [-2, -8]], [[4, -h * .55], [8, -6], [13, -7]], [[-6, 3], [-3, -2], [0, 2]]]) { const q = p.map(([a, b]) => [x + a, y + b]); line(q, '#c2541a', 4); line(q, '#ffae5c', 1.8); } },
    road() { pad(.02, .02, .98, .98, '#3c464a'); for (const b of [.1, .58]) line([P(.5, b), P(.5, b + .28)], '#f3f3e4', 2.4); },
  };
  const cache = new Map();
  // Returns {c, ox, oy}: a canvas and where the tile's top corner sits in it
  function sprite(kind, v = 0) {
    const key = kind + v; if (cache.has(key)) return cache.get(key);
    const big = ['home', 'bay', 'field', 'greenhouse'].includes(kind) ? 2 : 1, up = 90, w = big * 64 + 40, h = big * 32 + up + 14, c = document.createElement('canvas'), old = g;
    c.width = w * SS; c.height = h * SS; g = c.getContext('2d'); g.scale(SS, SS); g.translate(w / 2, up); DRAW[kind](v); g = old;
    const out = { c, ox: w / 2, oy: up, w, h }; cache.set(key, out); return out;
  }
  const forBuilding = b => sprite(b.type, b.type === 'turret' ? b.level : Sim.B[b.type].grow ? Math.min(3, (b.ripe || 0) * 4 | 0) : 0);

  // The machine that brings a crop in, seen from the side. f: which way it drives
  function harvester(ctx, x, y, f, t) {
    const old = g; g = ctx; g.save(); g.translate(x, y); g.scale(f, 1); oval(0, 1, 13, 5, '#14202c50'); box(-.16, -.12, .16, .12, 3, 12, '#3f8f55'); poly([[-3, -13], [5, -13], [6, -20], [-2, -20]], GLASS); line([[-3, -20.6], [6.6, -20.6]], HULL, 2.4); for (const a of [-7, 5]) { oval(a, -1, 4, 4, '#20292d'); oval(a, -1, 1.6, 1.6, STEEL); }
    for (let i = 0; i < 5; i++) { const q = t * 7 + i * 1.257; line([[14, -4], [14 + Math.cos(q) * 5, -4 + Math.sin(q) * 5]], '#ffc52e', 1.8); } g.restore(); g = old;
  }

  // Turret head at a screen point, pointing along the screen direction dx, dy
  function gun(ctx, x, y, dx, dy, lv, kick = 0, on = true, laser = false) {
    const old = g; g = ctx; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const len = 15 + lv, px = -dy, py = dx * .6, n = lv > 3 ? 3 : 2, body = on ? HULL : '#9aa3a0';
    const barrels = () => { if (laser) { const w = 4 + lv * .5, a = x + dx * len, b = y - 6 + dy * len; line([[x, y - 6], [a, b]], '#e9eee9', w + 2); line([[x + dx * 5, y - 6 + dy * 5], [a, b]], '#2b393e', w - 1); for (let i = 0; i < 3; i++) oval(x + dx * (7 + i * 3.4), y - 6 + dy * (7 + i * 3.4), 1.5, 2.6, on ? '#ff4fa0' : '#5b6569'); oval(a, b, 2.6, 2.6, kick ? '#fff' : on ? '#ff8cc4' : '#5b6569'); return; } for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 5, a = x + px * o - dx * kick * 3, b = y - 6 + py * o - dy * kick * 3; line([[a, b], [a + dx * len, b + dy * len]], '#1f282c', 3 + lv * .3); line([[a, b - 1], [a + dx * len, b + dy * len - 1]], '#74838a', 1); if (kick) oval(a + dx * (len + 3), b + dy * (len + 3), 3.4, 3, '#ffe9a0'); } };
    if (dy < 0) barrels(); oval(x, y - 1, 9, 5, DARK); g.beginPath(); g.ellipse(x, y - 1, 9, 5, 0, 0, Math.PI); g.lineTo(x - 9, y - 7); g.ellipse(x, y - 7, 9, 6, 0, Math.PI, 0); g.closePath(); g.fillStyle = body; g.fill(); g.beginPath(); g.ellipse(x, y - 1, 9, 5, 0, -.2, 1.3); g.lineTo(x + 3, y - 12); g.lineTo(x + 9, y - 7); g.closePath(); g.fillStyle = '#14202c33'; g.fill();
    line([[x - 7, y - 6], [x + 7, y - 6]], ORANGE, 2.4); if (dy >= 0) barrels(); oval(x, y - 13, 1.7, 1.7, on ? '#b6ff9a' : '#ff5b3a'); g = old;
  }

  // ---- Characters, drawn live. x, y is the ground point; aim is a screen direction or null
  function person(ctx, u, x, y, t, aim) {
    const old = g; g = ctx; const k = u.type, hit = u.flash > 0, C = c => hit ? '#fff' : c;
    g.save(); g.translate(x, y);
    if (k === 'rover') {
      const f = u.face || 1, bump = u.mv ? Math.sin(t * 22 + u.id) * .5 : 0; oval(0, 1, 14, 6, '#14202c55'); g.save(); g.scale(f, 1); g.translate(0, bump);
      poly([[-12, -2], [-9, -8], [9, -8], [13, -3], [10, 3], [-9, 3]], C('#20292d')); for (const a of [-8, -3, 2, 7]) oval(a, -.5, 2.3, 2.3, C(STEEL)); if (u.mv) for (let i = 0; i < 4; i++) { const a = ((i * 5 + t * 18) % 20) - 9; line([[a, 3], [a + 2, 3]], '#76868b', 1.2); }
      poly([[-11, -7], [-9, -13], [7, -13], [12, -7]], C(ORANGE)); poly([[-9, -13], [7, -13], [5, -15], [-7, -15]], C(lite(ORANGE, .45))); poly([[8, -12], [11.4, -7.6], [8.6, -7.6]], u.on === false ? '#5b6569' : '#d9fbff'); g.restore();
      let [dx, dy] = aim || [f, .35]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; line([[0, -18], [dx * 12, -18 + dy * 12]], C('#1f282c'), 3); oval(0, -17, 5, 4, C(HULL)); oval(0, -19.4, 1.4, 1.2, u.on === false ? '#ff5b3a' : '#b6ff9a');
    } else if (E[k]) { // the dead: hunched, one leg dragging, arms out
      const z = BULK[k] || 1, fast = k === 'runner', w = Math.sin(t * (fast ? 13 : 5) + u.id), step = u.mv ? w : 0, lurch = u.swing > 0 ? 4 : 0, skin = k === 'wader' ? '#7fa394' : ['#a9b88c', '#9aae93', '#b5b48e'][u.id % 3];
      const cloth = k === 'wader' ? '#3f5c58' : k === 'brute' ? '#5c4a4a' : fast ? '#8a3f3a' : ['#53687a', '#6d6350', '#5a5570', '#4f6a5c'][u.id % 4];
      if (u.wet) { for (const q of [0, .5]) { const e = (t * .7 + q) % 1; g.globalAlpha *= 1; g.beginPath(); g.ellipse(0, 0, (8 + e * 9) * z, (3.4 + e * 4) * z, 0, 0, 7); g.strokeStyle = '#d5ecec' + ['c0', '90', '60', '30'][e * 4 | 0]; g.lineWidth = 2; g.stroke(); } g.beginPath(); g.rect(-80, -120, 160, 120); g.clip(); g.translate(0, 6 * z); } // waist deep
      else oval(0, 0, 7 * z, 3 * z, '#14202c55'); g.scale((u.face || 1) * z, z); g.translate(u.mv ? w * .7 : 0, 0);
      line([[-1.8, -6], [-3 + step * 3, 0]], C('#2f3840'), 2.8); line([[1.6, -6], [2 - step * 3.4, 0]], C('#2f3840'), 2.8);
      const lean = fast ? 4 : 2; poly([[-4, -5], [-3.6 + lean * .4, -13], [lean + 2.6, -14.4], [4.4, -5]], C(cloth)); poly([[1.4, -13], [lean + 2.6, -14.4], [4.4, -5], [2, -5]], '#14202c33'); if (u.id % 2) oval(1, -8.5, 1.6, 2, '#7c2b28');
      line([[lean, -12.5], [lean + 7 + lurch, -12 + w]], C(skin), 2.2); line([[lean - 1, -11.6], [lean + 6 + lurch, -9.5 - w]], C(dark(skin, .2)), 2.2);
      oval(lean + 1.6, -17, 3.7, 4, C(skin)); poly([[lean - 2, -18], [lean - .6, -21.4], [lean + 3.4, -21], [lean + 1, -18.8]], C(['#3a332e', '#6b5b45', '#2b2f33'][u.id % 3])); oval(lean + 3.4, -17.4, 1, 1.1, '#ff3f2e'); line([[lean + 3, -14.6], [lean + 4.8, -14.8]], '#3a1f1f', 1.4);
      if (k === 'wader') { for (const [a, b, l] of [[-2.6, -12.6, 4], [.6, -13.4, 5]]) line([[a, b], [a - .6, b + l]], C('#5f8f3e'), 1.5); poly([[-4.4, -12], [-2, -17], [lean + 1, -14.6]], C('#5a7f73')); line([[lean - 1, -20], [lean - 2.4, -15.4]], C('#5f8f3e'), 1.3); }
    } else { // family
      const m = [[1, '#3d6f9c', '#4a3428'], [.98, '#d8574a', '#b5763a'], [.76, '#f2c038', '#4a3428'], [.62, '#58a06a', '#b5763a']][u.who], step = u.mv ? Math.sin(t * 10 + u.who) : 0; oval(0, 0, 6 * m[0], 2.6 * m[0], '#14202c50'); g.scale((u.face || 1) * m[0], m[0]); g.translate(0, -Math.abs(step) * 1.2);
      line([[-2, -5], [-2 + step * 2.4, 0]], '#38444f', 2.6); line([[2, -5], [2 - step * 2.4, 0]], '#38444f', 2.6); poly([[-4, -4.6], [-3.4, -13], [3.4, -13], [4, -4.6]], m[1]); line([[3, -11.4], [5 + step, -6]], m[1], 2); oval(.4, -16.4, 3.8, 4, '#f0c49b'); g.beginPath(); g.arc(.2, -17.4, 4.1, Math.PI * .95, Math.PI * 2.02); g.fillStyle = m[2]; g.fill(); if (u.who % 2) line([[-3, -17], [-4, -12.6]], m[2], 2.6); oval(2.4, -16.4, .7, .8, '#22282c');
    }
    g.restore(); g = old;
  }
  const E = Sim.E, BULK = { brute: 1.65, wader: 2.15 };

  // Painted ground, drawn once into a large canvas
  function ground(S, scale) {
    const N = Sim.N, c = document.createElement('canvas'), W = N * 64 + 80, H = N * 32 + 110; c.width = W * scale; c.height = H * scale; g = c.getContext('2d'); g.scale(scale, scale); g.translate(W / 2, 30);
    let s = S.seed * 7 + 3; const r = () => (s = (s * 16807 + 11) % 2147483647, (s < 0 ? s + 2147483647 : s) / 2147483647);
    // Cut earth under the board
    poly([P(0, N), P(N, N), P(N, N, -36), P(0, N, -36)], '#7b6650'); poly([P(N, N), P(N, 0), P(N, 0, -36), P(N, N, -36)], '#4d463f'); for (const [z, q] of [[-14, '#6a5743'], [-25, '#5c4c3c']]) { line([P(0, N, z), P(N, N, z)], q, 3); line([P(N, N, z), P(N, 0, z)], '#403b36', 3); }
    const at = (x, y) => Sim.inside(x, y) ? S.tiles[Sim.I(x, y)] : -1, wet = t => t === Sim.WATER || t === Sim.BRIDGE;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const n = (Math.sin(x * .6 + S.seed) + Math.sin(y * .5 + x * .25)) * .25 + .5; poly([P(x - .01, y - .01), P(x + 1.01, y - .01), P(x + 1.01, y + 1.01), P(x - .01, y + 1.01)], mix('#93a262', '#b5b670', Math.max(0, Math.min(1, n + r() * .14)))); }
    for (let i = 0; i < 1100; i++) { const x = r() * N, y = r() * N, t = at(x | 0, y | 0); if (t !== Sim.GRASS && t !== Sim.TREE) continue; const [a, b] = P(x, y); if (r() < .85) { const q = r() < .5 ? '#7d8f50' : '#cdc584'; line([[a - 2, b], [a - 3, b - 4]], q, 1.2); line([[a, b], [a, b - 5]], q, 1.2); line([[a + 2, b], [a + 3, b - 4]], q, 1.2); } else oval(a, b, 2.4, 1.4, '#a79c80'); }
    const rim = (grow, col) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (wet(at(x, y))) { const [a, b] = P(x + .5, y + .5); g.save(); g.beginPath(); for (const p of [[0, 0], [N, 0], [N, N], [0, N]]) g.lineTo(...P(...p)); g.clip(); oval(a, b, 28 + grow, 14 + grow * .5, col); for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) if (wet(at(x + dx, y + dy))) line([[a, b], P(x + .5 + dx, y + .5 + dy)], col, 24 + grow * 1.1); g.restore(); } };
    rim(9, '#c9b98a'); rim(3, '#5c9aa3'); rim(-5, '#3a7787');
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = at(x, y); if (t === Sim.ROCK) poly([P(x - .08, y - .08), P(x + 1.08, y - .08), P(x + 1.08, y + 1.08), P(x - .08, y + 1.08)], '#8d8b7a'); if (t === Sim.ORE) oval(...P(x + .5, y + .5), 27, 13, '#a08a66');
      if (t === Sim.BRIDGE) { box(x, y, x + 1, y + 1, -3, 4, '#7d8688', '#565f63'); const along = wet(at(x - 1, y)) && wet(at(x + 1, y)) && !(at(x, y - 1) === Sim.BRIDGE || at(x, y + 1) === Sim.BRIDGE) || at(x - 1, y) === Sim.BRIDGE || at(x + 1, y) === Sim.BRIDGE; for (const q of [.06, .94]) along ? line([P(x, y + q, 9), P(x + 1, y + q, 9)], '#dfe3da', 2) : line([P(x + q, y, 9), P(x + q, y + 1, 9)], '#dfe3da', 2); }
    }
    return { c, ox: W / 2, oy: 30, w: W, h: H };
  }
  return { TW, TH, LINKS, BULK, harvester, P, sprite, forBuilding, gun, person, ground };
})();
