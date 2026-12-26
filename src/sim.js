// Zombie Defense simulation: all game rules, no drawing. Runs in the page and in Node tests.
const Sim = (() => {
  const N = 40, GRASS = 0, WATER = 1, ROCK = 2, TREE = 3, BRIDGE = 4, ORE = 5;
  const DT = 0.05, C = N / 2 - 1; // C: the home's top corner, in the middle of the map
  const START = { wood: 120, metal: 140, food: 30, gold: 0 }, EATS = .08, KEEP = 20; // EATS: the family's food a second. KEEP: food never sold

  // ---- Balance tables -------------------------------------------------------
  // power: electricity made. draw: electricity used. grid: how far a source or pole supplies buildings. reach: how far a machine works.
  const B = {
    home:      { name: 'Home', size: 2, hp: 1200, range: 4.2, dmg: 9, rate: 1, power: 6, grid: 6.5, desc: 'Your family lives here. If it falls, the game is over. Its own panels make 6 power for whatever is close by.' },
    road:      { name: 'Road', cost: { metal: 1 }, size: 1, desc: 'Rovers drive almost twice as fast on it, and pick it when it gets them there sooner. Drag to lay a stretch.' },
    logger:    { name: 'Timber machine', cost: { metal: 30 }, size: 1, hp: 150, draw: 2, reach: 2, desc: 'Cuts wood by itself. More trees in reach, more wood.' },
    miner:     { name: 'Mining rig', cost: { wood: 30, metal: 15 }, size: 1, hp: 180, draw: 3, reach: 2, desc: 'Digs metal by itself. Place it beside orange-veined ore. More ore in reach, more metal.' },
    generator: { name: 'Generator', cost: { wood: 30, metal: 30 }, size: 1, hp: 160, power: 8, burn: .12, grid: 4.5, desc: 'Makes 8 power for everything within 4 tiles by burning a little wood. Lose it and whatever it feeds goes short.' },
    pole:      { name: 'Power line', cost: { metal: 3 }, size: 1, hp: 90, grid: 3.2, desc: 'Carries power a long way. Each pole joins others up to 7 tiles off and feeds everything within 3. Drag to run a line.' },
    turret:    { name: 'Sentry turret', cost: { wood: 10, metal: 45 }, size: 1, hp: 260, draw: 2, range: 4.8, dmg: 9, rate: .6, desc: 'Fires on its own at any zombie in range.' },
    bay:       { name: 'Drone bay', cost: { wood: 50, metal: 60 }, size: 2, hp: 320, draw: 2, desc: 'Builds rovers, ground drones that you command.' },
    fence:     { name: 'Barrier', cost: { metal: 4 }, size: 1, hp: 360, desc: 'Blocks everyone. Zombies go around it or tear through it. Drag to run a fence.' },
    gate:      { name: 'Gate', cost: { wood: 8, metal: 8 }, size: 1, hp: 420, desc: 'Lets drones through, and keeps zombies out until they break it. Place it on a barrier or a road.' },
  };
  // Farms: a crop ripens in grow seconds and gives yield food. Fields need daylight, greenhouses do not
  Object.assign(B, {
    field:      { name: 'Crop field', cost: { wood: 10, metal: 30 }, size: 2, hp: 110, draw: 1, grow: 34, yield: 18, sun: true, desc: 'Grows food by day, and its machine harvests it. Your family eats some, and you can sell the rest for gold.' },
    greenhouse: { name: 'Greenhouse', cost: { wood: 25, metal: 75 }, size: 2, hp: 150, draw: 3, grow: 26, yield: 18, desc: 'Grows food day and night under lamps, faster than a field.' },
  });
  const BUILD = ['road', 'logger', 'miner', 'generator', 'pole', 'turret', 'bay', 'fence', 'gate', 'field', 'greenhouse'];
  const BARS = ['fence', 'gate'], MAX_LEVEL = 4, SPAN = 7, ROAD_SPEED = 1.8; // SPAN: longest wire between two poles, in tiles
  const U = {
    rover: { name: 'Rover', cost: { metal: 35 }, draw: 1, hp: 120, dmg: 8, rate: .7, range: 2.7, speed: 2, train: 7 },
  };
  const E = {
    walker: { name: 'Walker', plural: 'Walkers', hp: 44, dmg: 8, rate: 1.1, speed: .85, scrap: 2, desc: 'Slow, and never stops.' },
    runner: { name: 'Runner', plural: 'Runners', hp: 30, dmg: 6, rate: .7, speed: 1.9, scrap: 2, desc: 'Very fast.' },
    brute:  { name: 'Brute', plural: 'Brutes', hp: 230, dmg: 26, rate: 1.5, speed: .65, scrap: 8, armor: 2, desc: 'Huge. Smashes barriers.' },
  };
  E.wader = { name: 'Wader', plural: 'Waders', hp: 420, dmg: 38, rate: 1.7, speed: .62, scrap: 14, armor: 3, wade: true, desc: 'Enormous. Walks straight through rivers.' };
  const WADERS = 8; // the first night they come
  // Bought with gold, for good. cost is the price, more is how much dearer each further level gets
  const TECH = {
    seeds:  { name: 'Better seeds', cost: 50, desc: 'Every harvest gives half as much food again.' },
    blades: { name: 'Diamond blades', cost: 80, desc: 'Timber machines and mining rigs work 40% faster.' },
    laser:  { name: 'Laser turrets', cost: 140, desc: 'All sentry turrets fire lasers: they hit at once, do half as much damage again, reach further and burn through thick skin.' },
    plates: { name: 'Rover armour', cost: 90, desc: 'Rovers can take 60% more damage.' },
    mesh:   { name: 'Titanium barriers', cost: 90, desc: 'Barriers and gates are 60% stronger.' },
    turbo:  { name: 'Turbo generators', cost: 120, desc: 'Each generator makes 4 more power from the same wood.' },
    focus:  { name: 'Laser focus', cost: 110, more: 1.7, needs: 'laser', desc: 'Laser turrets do 12% more damage. You can buy this again and again.' },
  };
  const dayLength = d => d === 1 ? 120 : 70;

  // ---- Helpers --------------------------------------------------------------
  const I = (x, y) => y * N + x, inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const D8 = [...D4, [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const hyp = Math.hypot, solid = t => t === WATER || t === ROCK || t === ORE;
  function rnd(S) { // mulberry32, with its state kept in the save
    S.rng = (S.rng + 0x6D2B79F5) | 0;
    let t = Math.imul(S.rng ^ S.rng >>> 15, 1 | S.rng);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  class Heap {
    constructor() { this.a = []; }
    push(k, v) {
      const a = this.a; let i = a.length; a.push([k, v]);
      while (i) { const p = i - 1 >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
    }
    pop() {
      const a = this.a, top = a[0], end = a.pop();
      if (a.length) {
        a[0] = end; let i = 0;
        for (;;) {
          let c = 2 * i + 1; if (c >= a.length) break;
          if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++;
          if (a[i][0] <= a[c][0]) break;
          [a[c], a[i]] = [a[i], a[c]]; i = c;
        }
      }
      return top;
    }
    get size() { return this.a.length; }
  }
  // Dijkstra outward from sources. cost(cell) is the price of entering a cell, Infinity if closed.
  function spread(sources, cost) {
    const dist = new Array(N * N).fill(Infinity), next = new Array(N * N).fill(-1), h = new Heap(), from = new Set(sources);
    for (const s of sources) { dist[s] = 0; h.push(0, s); }
    while (h.size) {
      const [d, c] = h.pop(); if (d > dist[c]) continue;
      const x = c % N, y = c / N | 0, here = cost(c);
      for (let k = 0; k < 8; k++) {
        const [dx, dy] = D8[k], nx = x + dx, ny = y + dy; if (!inside(nx, ny)) continue;
        const n = I(nx, ny); if (cost(n) === Infinity) continue;
        // Diagonals only through open ground, so nobody slips between two barriers.
        if (k > 3 && (cost(I(x, ny)) > 5 || cost(I(nx, y)) > 5 || here > 5 || cost(n) > 5)) continue;
        const nd = d + (k > 3 ? 1.414 : 1) * (from.has(c) ? 1 : here);
        if (nd < dist[n] - 1e-9) { dist[n] = nd; next[n] = c; h.push(nd, n); }
      }
    }
    return { dist, next };
  }

  // ---- Map ------------------------------------------------------------------
  // Mountains close one side (sometimes with a pass), a river guards another (sometimes with a bridge).
  function makeMap(S) {
    const r = () => rnd(S), tiles = new Array(N * N).fill(GRASS), road = new Array(N * N).fill(0);
    const far = (x, y) => hyp(x - C - .5, y - C - .5);
    const blob = (x, y, rad, t) => {
      const R = Math.ceil(rad + 1);
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const X = x + i | 0, Y = y + j | 0; if (!inside(X, Y)) continue; const k = I(X, Y);
        if (hyp(i, j) < rad + r() * .9 - .4 && far(X, Y) > 3.8 && tiles[k] === GRASS && !road[k]) tiles[k] = t;
      }
    };
    const ph = r() * 6, pass = r() < .5 ? 12 + r() * (N - 20) | 0 : -99;
    for (let x = 0; x < N; x++) {
      const deep = 4 + Math.sin(x / 4 + ph) * 1.5 + r() * 1.3;
      if (Math.abs(x - pass) > 1) for (let y = 0; y < deep; y++) tiles[I(x, y)] = ROCK;
    }
    const river = [];
    for (let y = 0; y < N; y++) {
      const mid = 7.5 + Math.sin(y / 6 + ph) * 2;
      for (let x = 0; x < N; x++) if (Math.abs(x - mid) < 1.6) { tiles[I(x, y)] = WATER; river.push([x, y]); }
    }
    if (r() < .6) { const by = 13 + r() * 16 | 0; for (const [x, y] of river) if (y === by) tiles[I(x, y)] = BRIDGE; }
    // The old county road, and a lane past the house
    for (let y = C + 2; y < N; y++) road[I(C, y)] = 1;
    for (let x = C - 5; x <= C + 6; x++) road[I(x, C + 4)] = 1;
    if (r() < .7) blob(N - 4, N - 4, 3 + r() * 2.5, ROCK);
    // Always a good timber and ore site near home
    blob(C - 5 + r() * 2, C + 7 + r(), 1.9, TREE); blob(C + 6 + r() * 2, C + 7 + r(), 1.5, ORE);
    blob(C - 5 + r() * 2, C - 4, 1.6, TREE); blob(C + 7 + r() * 2, C - 3 + r() * 2, 1.2, ORE);
    blob(13 + r() * 20, 30 + r() * 5, 1.8, WATER);
    for (let i = 0; i < 4; i++) blob(12 + r() * 25, 8 + r() * 28, 1 + r() * .7, i % 2 ? ROCK : ORE);
    for (let i = 0; i < 26; i++) blob(r() * N, r() * N, 1 + r() * 1.8, TREE);
    // Turn the land one of eight ways. The home sits in the middle, so it stays put.
    const swap = r() < .5, fx = r() < .5, fy = r() < .5; S.tiles = []; S.road = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let a = fx ? N - 1 - x : x, b = fy ? N - 1 - y : y; if (swap) [a, b] = [b, a];
      S.tiles[I(a, b)] = tiles[I(x, y)]; S.road[I(a, b)] = road[I(x, y)];
    }
  }

  function create(seed) {
    const S = { v: 1, seed, rng: seed | 0, t: 0, ...START, day: 1, phase: 'day', timer: dayLength(1),
      b: [], u: [], e: [], q: [], shots: [], fronts: [], wade: null, tech: {}, autosell: false, id: 1, over: null, stats: { slain: 0, lost: 0 }, goals: {} };
    makeMap(S); wake(S); add(S, 'home', C, C); refresh(S); pickFronts(S);
    for (let i = 0; i < 2; i++) S.u.push(rover(S, C + 2.6, C + .6 + i * .8));
    stepAside(S); economy(S, 0);
    return S;
  }
  // Rebuild the parts that are not saved
  function wake(S) {
    Object.defineProperty(S, 'x', { value: { events: [], occ: [], map: new Map(), cover: [], wires: [], grids: 0, edges: [], wet: [], field: null, wade: null, near: null, eco: null }, enumerable: false, writable: true, configurable: true });
    refresh(S); return S;
  }
  const save = S => JSON.stringify(S);
  const load = s => { const S = JSON.parse(s); if (S.v !== 1) throw Error('old save'); S.food ??= START.food; S.gold ??= 0; S.tech ??= {}; wake(S); stepAside(S); economy(S, 0); return S; };
  const emit = (S, type, o = {}) => { if (S.x.events.length < 400) S.x.events.push({ type, ...o }); };

  // ---- Buildings ------------------------------------------------------------
  const footprint = (x, y, s) => { const out = []; for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) if (inside(x + i, y + j)) out.push(I(x + i, y + j)); return out; };
  function ring(x, y, s) { const out = []; for (let i = 0; i < s; i++) for (const [a, b] of [[x + i, y - 1], [x + i, y + s], [x - 1, y + i], [x + s, y + i]]) if (inside(a, b)) out.push(I(a, b)); return out; }
  const mid = b => { const s = B[b.type].size / 2; return [b.x + s, b.y + s]; };
  const byId = (S, id) => S.x.map.get(id), homeOf = S => S.b.find(b => b.type === 'home');
  function add(S, type, x, y) {
    const b = { id: S.id++, type, x, y, hp: B[type].hp, level: 1, cd: 0, born: S.t };
    if (S.tech.mesh && BARS.includes(type)) { b.plus = 1.6; b.hp *= 1.6; } if (B[type].grow) b.ripe = 0;
    if (type === 'bay') { b.queue = []; b.prog = 0; b.rally = null; }
    S.b.push(b); return b;
  }
  const maxHp = b => B[b.type].hp * (1 + (b.level - 1) * .4) * (b.plus || 1);
  const roverHp = S => U.rover.hp * (S.tech.plates ? 1.6 : 1);
  const drawOf = b => (B[b.type].draw || 0) + b.level - 1;
  // Electricity. The home, generators and poles each supply the tiles around them. Areas that touch share their power,
  // and wires join poles to each other and to a source. X.cover: the grid of each tile, or -1. X.wires: pairs to draw.
  function wire(S) {
    const X = S.x, nodes = S.b.filter(b => B[b.type].grid), up = nodes.map((_, i) => i), top = i => up[i] === i ? i : up[i] = top(up[i]);
    const at = nodes.map(mid), owner = new Array(N * N).fill(-1); X.wires = [];
    const cover = i => {
      const r = B[nodes[i].type].grid, [cx, cy] = at[i], R = Math.ceil(r);
      for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) if (inside(x, y) && hyp(x + .5 - cx, y + .5 - cy) <= r) { const k = I(x, y); if (owner[k] < 0) owner[k] = i; else up[top(i)] = top(owner[k]); }
    };
    nodes.forEach((n, i) => { if (n.type !== 'pole') cover(i); });
    const spans = []; for (let i = 0; i < nodes.length; i++) for (let j = 0; j < i; j++) if (nodes[i].type === 'pole' || nodes[j].type === 'pole') { const d = hyp(at[i][0] - at[j][0], at[i][1] - at[j][1]); if (d <= SPAN) spans.push([d, i, j]); }
    for (const [, i, j] of spans.sort((a, b) => a[0] - b[0])) if (top(i) !== top(j)) { up[top(i)] = top(j); X.wires.push([nodes[i], nodes[j]]); }
    nodes.forEach((n, i) => { if (n.type === 'pole') cover(i); });
    // A building that stands in two areas joins them
    const cells = b => footprint(b.x, b.y, B[b.type].size).map(k => owner[k]).filter(o => o >= 0);
    for (const b of S.b) { const o = cells(b); for (const q of o) up[top(q)] = top(o[0]); }
    const ids = [...new Set(nodes.map((_, i) => top(i)))]; X.grids = ids.length;
    X.cover = owner.map(o => o < 0 ? -1 : ids.indexOf(top(o)));
    for (const b of S.b) { const o = cells(b); b.grid = o.length ? ids.indexOf(top(o[0])) : -1; }
  }
  const gridsAt = (S, x, y, s) => [...new Set(footprint(x, y, s).map(k => S.x.cover[k]).filter(g => g >= 0))];
  function refresh(S) {
    const X = S.x, home = homeOf(S); X.occ = new Array(N * N).fill(0); X.map = new Map();
    for (const b of S.b) { X.map.set(b.id, b); for (const k of footprint(b.x, b.y, B[b.type].size)) X.occ[k] = b.id; }
    wire(S); if (!home) return;
    // Zombie routes: open ground is cheap, buildings and barriers can be broken at a price
    const by = wade => k => { const t = S.tiles[k]; if (wade && t === WATER) return 1.2; if (solid(t)) return Infinity; const o = X.occ[k]; if (o) return { fence: 15, gate: 13 }[byId(S, o).type] || 11; return t === TREE ? 1.6 : 1; }, cost = by(false);
    X.field = spread(footprint(home.x, home.y, 2), cost);
    const property = S.b.filter(b => !BARS.includes(b.type)).flatMap(b => footprint(b.x, b.y, B[b.type].size));
    X.near = spread(property, cost); X.wade = spread(footprint(home.x, home.y, 2), by(true));
    X.edges = []; X.wet = []; // wet: edge tiles only a wader can come from, behind a river or in it
    for (let i = 0; i < N; i++) for (const [x, y] of [[i, 0], [i, N - 1], [0, i], [N - 1, i]]) if (X.field.dist[I(x, y)] < Infinity) X.edges.push([x, y]); else if (X.wade.dist[I(x, y)] < Infinity) X.wet.push([x, y]);
  }
  const canPay = (S, c) => Object.entries(c).every(([k, v]) => S[k] >= v);
  const pay = (S, c) => { for (const k in c) S[k] -= c[k]; };
  const missing = (S, c) => 'Not enough ' + Object.keys(c).filter(k => S[k] < c[k]).join(' or ');
  // Free power in one grid, or in the grid with most to spare (what a new drone would charge from)
  const spare = (S, grid) => grid === undefined ? Math.max(0, ...S.x.eco.grids.map(g => g.power - g.draw)) : grid < 0 ? 0 : S.x.eco.grids[grid].power - S.x.eco.grids[grid].draw;
  const NO_POWER = 'Not enough electricity. Build a generator';
  // Returns '' when a spot is fine, otherwise the reason in words
  function canPlace(S, type, x, y, free) {
    const d = B[type], s = d.size;
    if (!inside(x, y) || !inside(x + s - 1, y + s - 1)) return 'Off your land';
    for (const k of footprint(x, y, s)) {
      const t = S.tiles[k], on = byId(S, S.x.occ[k]), cx = k % N, cy = k / N | 0;
      if (t === WATER) return 'Can’t build on water'; if (t === ROCK) return 'Can’t build on mountains'; if (t === ORE) return 'Build beside the ore, not on it'; if (t === BRIDGE) return 'Keep the bridge clear';
      if (on && !(type === 'gate' && on.type === 'fence')) return 'Something is already here'; // a gate can replace a piece of barrier
      if (type === 'road' && S.road[k]) return 'Already a road';
      if (S.road[k] && !BARS.includes(type)) return 'There’s a road here';
      if (type !== 'road' && Math.min(cx, cy, N - 1 - cx, N - 1 - cy) < 3) return 'Too close to the edge of your land';
      if (type !== 'road' && S.e.some(e => hyp(e.x - cx - .5, e.y - cy - .5) < .8)) return 'Zombies in the way';
    }
    if (type === 'logger' && !inReach(S, x, y, 2, TREE)) return 'Needs trees within 2 tiles';
    if (type === 'miner' && !inReach(S, x, y, 2, ORE)) return 'Needs ore within 2 tiles';
    if (!free && !canPay(S, d.cost)) return missing(S, d.cost);
    const gs = gridsAt(S, x, y, s); if (!free && d.draw && gs.length && gs.reduce((a, g) => a + spare(S, g), 0) < d.draw) return NO_POWER; // out of reach of any power it can still be built, and waits
    return '';
  }
  function inReach(S, x, y, r, t) { let n = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (inside(x + i, y + j) && S.tiles[I(x + i, y + j)] === t && !S.x.occ[I(x + i, y + j)]) n++; return n; }
  function place(S, type, x, y) {
    if (S.over) return 'The game is over';
    const why = canPlace(S, type, x, y), s = B[type].size; if (why) return why;
    pay(S, B[type].cost);
    const old = type === 'gate' && byId(S, S.x.occ[I(x, y)]); if (old) S.b.splice(S.b.indexOf(old), 1);
    for (const k of footprint(x, y, s)) { if (S.tiles[k] === TREE) { S.tiles[k] = GRASS; S.wood += 3; } S.road[k] = type === 'road' ? 1 : type === 'gate' ? S.road[k] : 0; }
    if (type !== 'road') add(S, type, x, y);
    refresh(S); if (type !== 'road') stepAside(S); economy(S, 0); emit(S, 'built', { x: x + s / 2, y: y + s / 2 });
    return '';
  }
  function demolish(S, x, y) {
    const k = I(x, y), b = byId(S, S.x.occ[k]);
    if (b) {
      if (b.type === 'home') return 'Your family lives here'; const c = B[b.type].cost;
      for (const r in c) S[r] += Math.floor(c[r] * b.hp / maxHp(b) * .6 * b.level);
      S.b.splice(S.b.indexOf(b), 1); emit(S, 'razed', { x: mid(b)[0], y: mid(b)[1] });
    } else if (S.road[k]) S.road[k] = 0; else return 'Nothing to remove';
    refresh(S); economy(S, 0); return '';
  }
  const upgradeCost = b => {
    if (b.type !== 'turret' || b.level >= MAX_LEVEL) return null; const m = [1.1, 2, 3.2][b.level - 1], c = {};
    for (const k in B.turret.cost) c[k] = Math.round(B.turret.cost[k] * m / 5) * 5; return c;
  };
  function upgrade(S, b) {
    const c = upgradeCost(b); if (!c) return 'Already at its best'; if (!canPay(S, c)) return missing(S, c); if (spare(S, b.grid) < 1) return NO_POWER;
    pay(S, c); const r = b.hp / maxHp(b); b.level++; b.hp = maxHp(b) * r; economy(S, 0); emit(S, 'built', { x: mid(b)[0], y: mid(b)[1] }); return '';
  }
  const turretStats = (S, b) => { const d = B.turret, l = b.level - 1, z = S.tech.laser; return { range: d.range + l * .45 + (z ? .6 : 0), dmg: d.dmg * (1 + l * .65) * (z ? 1.5 * 1.12 ** (S.tech.focus || 0) : 1), rate: d.rate * (1 - l * .08) }; };

  // ---- Electricity and resources ---------------------------------------------
  // Who is served first when power runs short. Timber comes first, because generators burn wood
  const ORDER = ['logger', 'turret', 'rover', 'field', 'greenhouse', 'miner', 'bay'];
  const genPower = S => B.generator.power + (S.tech.turbo ? 4 : 0);
  function economy(S, dt) {
    let burn = 0, wood = .35, metal = .3, food = -EATS; const fast = S.tech.blades ? 1.4 : 1; const grids = Array.from({ length: S.x.grids }, () => ({ power: 0, draw: 0 })), logs = new Set(S.b.filter(b => b.type === 'logger').map(b => b.grid));
    // Out of wood, the home's own firewood still keeps two generators going, those that feed timber machines first
    const gens = S.b.filter(b => b.type === 'generator').sort((a, b) => logs.has(b.grid) - logs.has(a.grid)); gens.forEach((b, i) => b.on = S.wood > .5 || i < 2);
    for (const b of S.b) if (b.type === 'home') grids[b.grid].power += B.home.power; else if (b.type === 'generator' && b.on) { grids[b.grid].power += genPower(S); burn += B.generator.burn; }
    const left = grids.map(g => g.power), take = (g, n) => { grids[g].draw += n; if (left[g] < n) return false; left[g] -= n; return true; };
    const charge = () => { let g = 0; left.forEach((v, i) => { if (v > left[g]) g = i; }); return grids.length > 0 && take(g, 1); }; // drones charge from whichever grid has most to spare
    for (const type of ORDER) {
      if (type === 'rover') { for (const u of S.u) u.on = charge(); for (const b of S.b) if (b.queue) b.queue.forEach(charge); }
      else for (const b of S.b) if (b.type === type) b.on = b.grid >= 0 && take(b.grid, drawOf(b));
    }
    for (const b of S.b) {
      if (b.type === 'pole') b.on = grids[b.grid].power > 0;
      if (b.type === 'logger') wood += b.rate = b.on ? Math.min(10, inReach(S, b.x, b.y, 2, TREE)) * .1 * fast : 0;
      if (b.type === 'miner') metal += b.rate = b.on ? Math.min(8, inReach(S, b.x, b.y, 2, ORE)) * .1 * fast : 0;
    }
    for (const b of S.b) { // crops
      const d = B[b.type]; if (!d.grow) continue; b.rate = b.on && !(d.sun && S.phase === 'night') ? yieldOf(S, b) / d.grow : 0; food += b.rate; if (!b.rate) continue;
      b.ripe = (b.ripe || 0) + dt / d.grow; if (b.ripe >= 1) { b.ripe = 0; S.food += yieldOf(S, b); emit(S, 'harvest', { x: mid(b)[0], y: mid(b)[1], food: yieldOf(S, b) }); }
    }
    const fed = S.food > 0; S.food = Math.max(0, S.food - EATS * dt); if (fed && S.food === 0) emit(S, 'hungry');
    wood -= burn; S.wood = Math.max(0, S.wood + wood * dt); S.metal += metal * dt;
    const short = grids.some(g => g.power < g.draw); if (short && S.x.eco && !S.x.eco.short) emit(S, 'short');
    S.x.eco = { wood, metal, food, power: grids.reduce((a, g) => a + g.power, 0), draw: grids.reduce((a, g) => a + g.draw, 0), grids, short };
  }

  const yieldOf = (S, b) => Math.round(B[b.type].yield * (S.tech.seeds ? 1.5 : 1));
  // Selling: a buyer takes extra food by day, one gold each. The family's own store is never sold
  const extraFood = S => Math.max(0, Math.floor(S.food - KEEP));
  function sellFood(S) { const n = extraFood(S); if (S.phase !== 'day') return 'The buyer only comes by day'; if (!n) return `Nothing to sell. Your family keeps ${KEEP} food`; S.food -= n; S.gold += n; emit(S, 'sold', { gold: n }); return ''; }
  const techCost = (S, id) => Math.round(TECH[id].cost * (TECH[id].more || 1) ** (S.tech[id] || 0) / 5) * 5;
  const techDone = (S, id) => !!S.tech[id] && !TECH[id].more;
  function research(S, id) {
    const t = TECH[id]; if (techDone(S, id)) return 'You already have this'; if (t.needs && !S.tech[t.needs]) return `Needs ${TECH[t.needs].name.toLowerCase()} first`; const c = techCost(S, id); if (S.gold < c) return 'Not enough gold';
    S.gold -= c; S.tech[id] = (S.tech[id] || 0) + 1;
    if (id === 'mesh') for (const b of S.b) if (BARS.includes(b.type)) { b.plus = 1.6; b.hp *= 1.6; } if (id === 'plates') for (const u of S.u) u.hp *= 1.6;
    economy(S, 0); emit(S, 'tech', { id }); return '';
  }

  // ---- Drones ---------------------------------------------------------------
  const rover = (S, x, y) => ({ id: S.id++, type: 'rover', x, y, hp: roverHp(S), cd: 0, px: x, py: y, path: null, tgt: 0, re: 0, dir: 1, mv: 0, on: true });
  function train(S, b, type = 'rover') {
    const d = U[type]; if (!b.on) return 'The drone bay has no electricity';
    if (b.queue.length >= 5) return 'The queue is full'; if (spare(S) < d.draw) return NO_POWER; if (!canPay(S, d.cost)) return missing(S, d.cost);
    pay(S, d.cost); b.queue.push(type); economy(S, 0); return '';
  }
  const walkCost = S => k => { const t = S.tiles[k]; if (solid(t)) return Infinity; const o = S.x.occ[k]; if (o && byId(S, o).type !== 'gate') return Infinity; return S.road[k] || t === BRIDGE ? 1 / ROAD_SPEED : t === TREE ? 1.4 : 1; };
  const shut = (S, x, y) => x < 0 || y < 0 || !inside(x | 0, y | 0) || walkCost(S)(I(x | 0, y | 0)) === Infinity;
  // Drones standing where a building went up move to the closest open ground
  function stepAside(S) {
    for (const u of S.u) if (shut(S, u.x, u.y)) {
      let best = null; for (let k = 0; k < N * N; k++) { const x = k % N + .5, y = (k / N | 0) + .5, d = hyp(x - u.x, y - u.y); if ((!best || d < best[0]) && !shut(S, x, y)) best = [d, x, y]; }
      if (!best) continue; const waiting = !u.path || !u.path.length; [, u.x, u.y] = best; u.chase = null;
      if (waiting) { u.px = u.x; u.py = u.y; } else u.path = findPath(S, u.x, u.y, u.px, u.py).path;
    }
  }
  function clearLine(S, x0, y0, x1, y1) { const n = Math.ceil(hyp(x1 - x0, y1 - y0) * 12); for (let i = 1; i <= n; i++) if (shut(S, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false; return true; }
  function lineCost(S, x0, y0, x1, y1) { const cost = walkCost(S), d = hyp(x1 - x0, y1 - y0), n = Math.ceil(d * 4) || 1; let sum = 0; for (let i = 0; i < n; i++) sum += cost(I(x0 + (x1 - x0) * (i + .5) / n | 0, y0 + (y1 - y0) * (i + .5) / n | 0)); return sum / n * d; }
  // A* to a point by the quickest way, roads included, or as close as one can get. reached says which
  function findPath(S, x0, y0, x1, y1) {
    const straight = clearLine(S, x0, y0, x1, y1) ? lineCost(S, x0, y0, x1, y1) : Infinity; if (hyp(x1 - x0, y1 - y0) < 2 && straight < Infinity) return { path: [[x1, y1]], reached: true };
    const clamp = v => Math.min(N - 1, Math.max(0, v | 0)), cost = walkCost(S), start = I(clamp(x0), clamp(y0)), gx = clamp(x1), gy = clamp(y1), goal = I(gx, gy);
    const dist = new Map([[start, 0]]), from = new Map(), h = new Heap(); h.push(0, start);
    let best = start, bh = Infinity;
    while (h.size) {
      const [, k] = h.pop(), x = k % N, y = k / N | 0, left = hyp(x - gx, y - gy);
      if (left < bh) { bh = left; best = k; } if (k === goal) break;
      for (let i = 0; i < 8; i++) {
        const [dx, dy] = D8[i], X = x + dx, Y = y + dy; if (!inside(X, Y)) continue; const n = I(X, Y), c = cost(n); if (c === Infinity) continue;
        if (i > 3 && (cost(I(x, Y)) === Infinity || cost(I(X, y)) === Infinity)) continue;
        const d = dist.get(k) + c * (i > 3 ? 1.414 : 1); if (d < (dist.get(n) ?? Infinity)) { dist.set(n, d); from.set(n, k); h.push(d + hyp(X - gx, Y - gy) / ROAD_SPEED, n); }
      }
    }
    const cells = []; for (let k = best; k !== start && k !== undefined; k = from.get(k)) cells.unshift([k % N + .5, (k / N | 0) + .5]);
    const reached = best === goal; if (reached && cells.length) cells[cells.length - 1] = [x1, y1];
    // Straighten, but only where cutting the corner is no slower than following the road
    const steps = cells.map((c, i) => lineCost(S, ...(i ? cells[i - 1] : [x0, y0]), ...c)); if (reached && straight <= steps.reduce((a, b) => a + b, 0) * 1.02) return { path: [[x1, y1]], reached };
    const path = []; let cx = x0, cy = y0;
    for (let i = 0; i < cells.length;) { let j = i, sum = steps[i]; while (j + 1 < cells.length && clearLine(S, cx, cy, ...cells[j + 1]) && lineCost(S, cx, cy, ...cells[j + 1]) <= (sum + steps[j + 1]) * 1.02) sum += steps[++j]; path.push(cells[j]); [cx, cy] = cells[j]; i = j + 1; }
    return { path, reached };
  }
  // Send drones to a spot (they shoot what they meet) or at one zombie. False when something shuts some of them out
  function order(S, ids, x, y, target = 0) {
    const us = S.u.filter(u => ids.includes(u.id)), spots = []; let ok = true;
    for (let r = 0; spots.length < us.length && r < 9; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r) { const a = x + i * .7, b = y + j * .7; if (!shut(S, a, b) && spots.length < us.length) spots.push([a, b]); }
    us.forEach((u, i) => { const [a, b] = spots[i] || [x, y], f = findPath(S, u.x, u.y, a, b); u.px = a; u.py = b; u.tgt = target; u.path = f.path; u.chase = null; ok = ok && f.reached; });
    return ok;
  }
  // Which way someone looks on screen: dir for the usual view, dir2 for the view turned a quarter
  function face(u, x, y) { const a = x - u.x, b = y - u.y; if (Math.abs(a - b) > .1) u.dir = a > b ? 1 : -1; if (Math.abs(a + b) > .1) u.dir2 = a + b > 0 ? 1 : -1; }
  const aim = (o, x, y, t) => { const d = hyp(t.x - x, t.y - y) || 1; o.aim = [(t.x - x) / d, (t.y - y) / d]; };
  function walk(S, u, dt, x, y, sp) {
    const d = hyp(x - u.x, y - u.y); if (d < .04) return true;
    const k = I(u.x | 0, u.y | 0), s = Math.min(d, sp * dt * (S.road[k] || S.tiles[k] === BRIDGE ? ROAD_SPEED : S.tiles[k] === TREE ? .7 : 1)), nx = u.x + (x - u.x) / d * s, ny = u.y + (y - u.y) / d * s;
    let free = !shut(S, nx, ny) || shut(S, u.x, u.y);
    if (free) { u.x = nx; u.y = ny; }
    else { // caught on a corner: slide along it, or failing that ease back to the middle of the tile
      const dx = x - u.x, dy = y - u.y, sy = u.y + Math.sign(dy) * Math.min(Math.abs(dy), s), sx = u.x + Math.sign(dx) * Math.min(Math.abs(dx), s);
      if (Math.abs(dy) > .02 && !shut(S, u.x, sy)) { u.y = sy; free = true; } else if (Math.abs(dx) > .02 && !shut(S, sx, u.y)) { u.x = sx; free = true; }
      else { u.x += ((u.x | 0) + .5 - u.x) * .2; u.y += ((u.y | 0) + .5 - u.y) * .2; }
    }
    u.mv = 1; face(u, x, y); return d - s < .04 || !free;
  }
  function hurt(S, e, dmg, burn) {
    e.hp -= burn ? dmg : Math.max(dmg * .2, dmg - (E[e.type].armor || 0)); e.flash = .1;
    if (e.hp <= 0 && !e.dead) { e.dead = true; S.metal += E[e.type].scrap; S.stats.slain++; emit(S, 'slain', { x: e.x, y: e.y, scrap: E[e.type].scrap }); }
  }
  function drones(S, dt) {
    for (const u of S.u) {
      const d = U[u.type]; u.cd -= dt * (u.on ? 1 : .5); u.re -= dt; u.mv = 0; u.flash = Math.max(0, (u.flash || 0) - dt);
      if (S.phase === 'day' && u.on) u.hp = Math.min(roverHp(S), u.hp + d.hp * .03 * dt);
      const moving = u.path && u.path.length; let t = u.tgt && S.e.find(e => e.id === u.tgt); if (!t) u.tgt = 0;
      const hunted = !!t;
      if (!t) { let best = moving ? d.range : d.range + 1.6; for (const e of S.e) { const q = hyp(e.x - u.x, e.y - u.y); if (q < best && (moving || hyp(e.x - u.px, e.y - u.py) < 5)) { best = q; t = e; } } }
      if (t) {
        aim(u, u.x, u.y, t);
        if (hyp(t.x - u.x, t.y - u.y) <= d.range) {
          if (u.cd <= 0) { u.cd = d.rate; shoot(S, u.x, u.y, 13, t, d.dmg); emit(S, 'shot', { by: 'rover' }); }
          if (!moving || hunted) { face(u, t.x, t.y); continue; } // on the way somewhere it keeps driving and shoots as it goes
        } else if (!moving || hunted) {
          if (u.re <= 0) { u.chase = findPath(S, u.x, u.y, t.x, t.y).path; u.re = .5; }
          if (u.chase && u.chase.length) { if (walk(S, u, dt, ...u.chase[0], d.speed)) u.chase.shift(); continue; }
        }
      } else u.aim = null;
      if (moving) { if (walk(S, u, dt, ...u.path[0], d.speed)) u.path.shift(); }
      else if (hyp(u.x - u.px, u.y - u.py) > .5 && u.re <= 0) { u.path = findPath(S, u.x, u.y, u.px, u.py).path; u.re = 1.5; }
    }
    for (let i = 0; i < S.u.length; i++) for (let j = i + 1; j < S.u.length; j++) { // elbow room
      const a = S.u[i], b = S.u[j], dx = a.x - b.x, dy = a.y - b.y, q = hyp(dx, dy); if (q > .5 || q < 1e-4) continue;
      const p = (.5 - q) * .12 / q; if (!shut(S, a.x + dx * p, a.y + dy * p)) { a.x += dx * p; a.y += dy * p; } if (!shut(S, b.x - dx * p, b.y - dy * p)) { b.x -= dx * p; b.y -= dy * p; }
    }
    S.u = S.u.filter(u => { if (u.hp <= 0) { S.stats.lost++; emit(S, 'fell', { x: u.x, y: u.y }); } return u.hp > 0; });
    for (const b of S.b) if (b.queue && b.queue.length && b.on) {
      b.prog += dt; if (b.prog < U[b.queue[0]].train) continue; b.prog = 0; b.queue.shift();
      const out = ring(b.x, b.y, 2).filter(k => walkCost(S)(k) < Infinity).sort((p, q) => (S.road[q] || 0) - (S.road[p] || 0))[0];
      const [x, y] = out === undefined ? mid(b) : [out % N + .5, (out / N | 0) + .5], u = rover(S, x, y); S.u.push(u);
      if (out === undefined) stepAside(S); if (b.rally) order(S, [u.id], ...b.rally); emit(S, 'trained', { x, y });
    }
  }

  // ---- Zombies --------------------------------------------------------------
  // Nights never end, so waves grow by formula. Past the crowd limit they grow tougher instead.
  const CROWD = 170;
  function waveFor(S, n = S.day) {
    const w = { walker: 4 + n * 3, runner: n > 2 ? (n - 1) * 2 : 0, brute: n > 4 ? Math.floor((n - 2) * .7) : 0 }, all = w.walker + w.runner + w.brute, k = Math.min(1, CROWD / all), out = {}; if (n >= WADERS) w.wader = Math.min(12, (n - WADERS >> 1) + 1);
    for (const t in w) if (w[t]) out[t] = Math.max(1, Math.round(w[t] * k)); return out;
  }
  const toughness = n => (1 + (n - 1) * .1 + Math.max(0, n - 8) ** 2 * .045) * Math.max(1, (n * 5.7) / CROWD);
  const frontsFor = n => n < 2 ? 1 : n < 4 ? 2 : n < 7 ? 3 : n < 11 ? 4 : 5;
  const strays = n => n < 3 ? 0 : .15; // share of zombies that wander in from anywhere
  // Tonight's main directions: anywhere on the edge of the map that nature has left open, spread apart
  function pickFronts(S) {
    const ed = S.x.edges, any = () => ed[rnd(S) * ed.length | 0]; S.fronts = [];
    while (S.fronts.length < frontsFor(S.day)) { let best = null; for (let i = 0; i < (S.fronts.length ? 10 : 1); i++) { const p = any(), d = Math.min(99, ...S.fronts.map(f => hyp(f[0] - p[0], f[1] - p[1]))); if (!best || d > best[0]) best = [d, p]; } S.fronts.push(best[1]); }
    // Waders come from behind a river if there is a way, otherwise from anywhere
    const wet = S.x.wet.length ? S.x.wet : ed; S.wade = S.day >= WADERS ? wet[rnd(S) * wet.length | 0] : null;
  }
  function nightfall(S) {
    S.phase = 'night'; if (S.day >= WADERS && !S.wade) pickFronts(S); const w = waveFor(S), list = [];
    for (const type in w) for (let i = 0; i < w[type]; i++) list.push([type, (i + .5) / w[type] + rnd(S) * .08]);
    list.sort((a, b) => a[1] - b[1]); const span = Math.min(45, 10 + list.length * .7);
    S.q = list.map(([type, at], i) => {
      if (E[type].wade) { const lot = [...S.x.wet, ...S.x.edges].filter(p => hyp(p[0] - S.wade[0], p[1] - S.wade[1]) < 3); return { type, at: S.t + 1 + at * span, from: lot[rnd(S) * lot.length | 0] }; }
      const f = S.fronts[i % S.fronts.length], lot = rnd(S) < strays(S.day) ? S.x.edges : S.x.edges.filter(p => hyp(p[0] - f[0], p[1] - f[1]) < 3.6);
      return { type, at: S.t + 1 + at * span, from: lot[rnd(S) * lot.length | 0] };
    });
    S.total = S.q.length; emit(S, 'night', { day: S.day });
  }
  const callEarly = S => { if (S.phase !== 'day' || S.over) return; const g = earlyBonus(S); S.metal += g; S.timer = 0; emit(S, 'bonus', { metal: g }); };
  const earlyBonus = S => Math.round(S.timer * .4);
  function dawn(S) {
    const gift = 15 + S.day * 4; S.metal += gift; S.wood += gift; emit(S, 'dawn', { day: S.day, gift });
    S.day++; S.phase = 'day'; S.timer = dayLength(S.day); pickFronts(S); if (S.autosell && extraFood(S)) sellFood(S);
  }
  function harm(S, b, dmg) {
    b.hp -= dmg; b.hit = S.t; emit(S, 'thud', { x: mid(b)[0], y: mid(b)[1], what: b.type }); if (b.hp > 0) return;
    S.b.splice(S.b.indexOf(b), 1); emit(S, 'ruined', { x: mid(b)[0], y: mid(b)[1], what: b.type });
    if (b.type === 'home') { S.over = 'lost'; emit(S, 'lost'); return; }
    refresh(S); economy(S, 0);
  }
  function zombies(S, dt) {
    S.q = S.q.filter(z => {
      if (z.at > S.t) return true; const hp = E[z.type].hp * toughness(S.day), [x, y] = z.from;
      S.e.push({ id: S.id++, type: z.type, x: x + .2 + rnd(S) * .6, y: y + .2 + rnd(S) * .6, hp, max: hp, cd: .5, dir: 1, born: S.t, ox: rnd(S) * .6 - .3, oy: rnd(S) * .6 - .3, raid: rnd(S) < .4 }); return false;
    });
    for (const e of S.e) {
      const d = E[e.type], sp = d.speed; e.cd -= dt; e.flash = Math.max(0, (e.flash || 0) - dt); e.swing = Math.max(0, (e.swing || 0) - dt); e.mv = 0;
      let t = null, q = 1.5; for (const u of S.u) { const r = hyp(u.x - e.x, u.y - e.y); if (r < q && u.hp > 0) { q = r; t = u; } } // turn on drones who come close
      if (t) {
        if (q < .8) { if (e.cd <= 0) { e.cd = d.rate; e.swing = .25; t.hp -= d.dmg; t.flash = .12; emit(S, 'clash', { x: t.x, y: t.y }); } face(e, t.x, t.y); continue; }
        const nx = e.x + (t.x - e.x) / q * sp * dt, ny = e.y + (t.y - e.y) / q * sp * dt;
        if (!shut(S, nx, ny) && !S.x.occ[I(nx | 0, ny | 0)]) { e.x = nx; e.y = ny; e.mv = 1; face(e, t.x, t.y); continue; }
      }
      // Some go for the nearest thing you own, the rest head straight for the family
      const cell = v => Math.min(N - 1, Math.max(0, v | 0)), k = I(cell(e.x), cell(e.y)), n = (d.wade ? S.x.wade : e.raid ? S.x.near : S.x.field).next[k], on = byId(S, S.x.occ[k]), b = on || n >= 0 && byId(S, S.x.occ[n]);
      if (b) {
        const bx = on ? e.x : n % N + .5, by = on ? e.y : (n / N | 0) + .5, r = hyp(bx - e.x, by - e.y); face(e, bx, by);
        if (r > .88) { e.x += (bx - e.x) / r * sp * dt; e.y += (by - e.y) / r * sp * dt; e.mv = 1; }
        else if (e.cd <= 0) { e.cd = d.rate; e.swing = .25; harm(S, b, d.dmg); if (S.over) return; if (b.hp <= 0 && !BARS.includes(b.type)) e.raid = false; }
        continue;
      }
      if (n < 0) continue;
      const tx = n % N + .5 + e.ox, ty = (n / N | 0) + .5 + e.oy, r = hyp(tx - e.x, ty - e.y) || 1, s = Math.min(r, sp * dt * (S.tiles[k] === TREE ? .75 : S.tiles[k] === WATER ? .8 : 1));
      face(e, tx, ty); e.x += (tx - e.x) / r * s; e.y += (ty - e.y) / r * s; e.mv = 1;
    }
  }
  const shoot = (S, x, y, z, t, dmg) => S.shots.push({ x, y, z, tid: t.id, tx: t.x, ty: t.y, d0: Math.max(.3, hyp(t.x - x, t.y - y)), dmg });
  function turrets(S, dt) {
    for (const b of S.b) {
      if (b.type === 'home' ? S.food <= 0 : !(b.type === 'turret' && b.on)) continue; b.cd -= dt; if (b.cd > 0) continue;
      const s = b.type === 'home' ? B.home : turretStats(S, b), [x, y] = mid(b); let t = null, best = Infinity;
      for (const e of S.e) if (!e.dead && hyp(e.x - x, e.y - y) <= s.range) { const v = Math.min(1e6, S.x.wade.dist[I(e.x | 0, e.y | 0)]); if (v < best) { best = v; t = e; } }
      if (!t) { b.cd = .1; continue; }
      b.cd = s.rate; b.shot = S.t; aim(b, x, y, t);
      if (b.type === 'turret' && S.tech.laser) { emit(S, 'beam', { x, y, lv: b.level, tx: t.x, ty: t.y }); hurt(S, t, s.dmg, true); continue; }
      shoot(S, x, y, b.type === 'home' ? 30 : 34, t, s.dmg); emit(S, 'shot', { by: b.type });
    }
    for (const p of S.shots) {
      const t = S.e.find(e => e.id === p.tid); if (t) { p.tx = t.x; p.ty = t.y; }
      const q = hyp(p.tx - p.x, p.ty - p.y), s = 18 * dt; if (q <= s) { p.done = true; if (t) hurt(S, t, p.dmg); } else { p.x += (p.tx - p.x) / q * s; p.y += (p.ty - p.y) / q * s; }
    }
    S.shots = S.shots.filter(p => !p.done); S.e = S.e.filter(e => !e.dead);
  }

  // ---- One tick -------------------------------------------------------------
  function step(S) {
    if (S.over) return; S.t += DT; economy(S, DT);
    if (S.phase === 'day') {
      S.timer -= DT; for (const b of S.b) if (b.hp < maxHp(b) && (b.type !== 'home' || S.food > 0)) /* a hungry family neither mends nor shoots */ b.hp = Math.min(maxHp(b), b.hp + maxHp(b) * .025 * DT);
      if (S.timer <= 0) nightfall(S);
    }
    drones(S, DT); zombies(S, DT); if (S.over) return; turrets(S, DT);
    if (S.phase === 'night' && !S.q.length && !S.e.length) dawn(S);
  }
  // Cells zombies will walk from a point on the edge to the home, for the route preview
  function route(S, [x, y], wade) { const out = []; let k = I(x, y); while (k >= 0 && out.length < 300) { out.push([k % N, k / N | 0]); if (byId(S, S.x.occ[k])?.type === 'home') break; k = (wade ? S.x.wade : S.x.field).next[k]; } return out; }

  return { N, GRASS, WATER, ROCK, TREE, BRIDGE, ORE, DT, C, B, BUILD, BARS, MAX_LEVEL, U, E, TECH, KEEP, WADERS, roverHp, genPower, yieldOf, extraFood, sellFood, techCost, techDone, research, I, inside, create, save, load, step, place, canPlace, demolish, upgrade, upgradeCost, turretStats, drawOf, spare, train, order, inReach, waveFor, frontsFor, strays, callEarly, earlyBonus, route, maxHp, mid, byId, homeOf, canPay, dayLength, footprint, gridsAt, SPAN, face, shut };
})();
if (typeof module !== 'undefined') module.exports = Sim;
