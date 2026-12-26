// Rule checks. Run: node tests/rules.js
const Sim = require('../src/sim.js'), assert = require('assert'); const { N, I } = Sim;
const test = (name, f) => { f(); console.log('ok  ' + name); };
const run = (S, secs) => { for (let i = 0; i < secs / Sim.DT && !S.over; i++) Sim.step(S); };
const flat = () => { const S = Sim.create(5); S.tiles.fill(0); S.road.fill(0); S.wood = S.metal = 1e5; S.u = []; Sim.place(S, 'road', 19, 21); return S; };

test('300 maps: some edge is closed by nature, plenty is open, timber and ore are near home', () => {
  let least = 1, most = 0, whole = 0;
  for (let s = 1; s <= 300; s++) {
    const S = Sim.create(s * 31), open = S.x.edges.length / (4 * N); least = Math.min(least, open); most = Math.max(most, open);
    const sides = [[0, 1], [N - 1, 1], [0, 0], [N - 1, 0]].filter(([v, a]) => S.x.edges.filter(p => p[a] === v).length > 3).length; if (sides < 4) whole++;
    for (const type of ['logger', 'miner']) { let ok = 0; for (let y = 9; y < 31; y++) for (let x = 9; x < 31; x++) if (!Sim.canPlace(S, type, x, y, true)) ok++; assert(ok, `no ${type} site on map ${s}`); }
  }
  console.log(`    open edge ${(least * 100).toFixed(0)}% to ${(most * 100).toFixed(0)}%, ${whole} of 300 maps have a whole side closed`); assert(least > .3 && most < .95);
});
test('over many nights zombies arrive on every side that is open', () => {
  const S = Sim.create(62), seen = new Set(); S.metal = 1e6; Sim.homeOf(S).hp = 1e9;
  const side = (x, y) => x < 1 ? 'W' : x > N - 1 ? 'E' : y < 1 ? 'N' : y > N - 1 ? 'S' : '', open = new Set(S.x.edges.map(([x, y]) => side(x + .5, y + .5)).filter(Boolean));
  for (let d = 0; d < 14; d++) { S.timer = 0; Sim.step(S); while (S.phase === 'night') { Sim.step(S); for (const e of S.e) { if (S.t - e.born < .06) seen.add(side(e.x, e.y)); e.hp = 0; e.dead = true; } S.e = []; } }
  for (const s of open) assert(seen.has(s), 'nothing came from ' + s); assert(S.day === 15);
});
test('drones reach where they are sent on 200 maps', () => {
  for (let s = 1; s <= 200; s++) { const S = Sim.create(s * 17), k = Sim.route(S, S.fronts[0])[4]; assert(Sim.order(S, S.u.map(u => u.id), k[0] + .5, k[1] + .5)); S.timer = 1e9; run(S, 45); for (const u of S.u) assert(Math.hypot(u.x - k[0] - .5, u.y - k[1] - .5) < 1.8, 'stuck on map ' + s); }
});
test('barriers stop drones, gates let them through, zombies must break in', () => {
  for (const gate of [false, true]) {
    const S = flat(); for (let i = 14; i <= 25; i++) for (const [x, y] of [[i, 14], [i, 25], [14, i], [25, i]]) Sim.place(S, 'fence', x, y); if (gate) assert.equal(Sim.place(S, 'gate', 25, 20), '');
    S.u.push({ ...Sim.create(1).u[0], x: 22.5, y: 20.5, px: 22.5, py: 20.5 }); assert.equal(Sim.order(S, S.u.map(u => u.id), 30.5, 20.5), gate); S.timer = 1e9; run(S, 20); assert.equal(S.u[0].x > 26, gate);
    S.u = []; S.timer = 0; let first = null; for (let i = 0; i < 4000 && !first; i++) { Sim.step(S); first = S.b.find(b => b.hp < Sim.maxHp(b)); } assert(Sim.BARS.includes(first.type), 'zombies hit ' + first.type);
  }
});
test('electricity limits building, drones and upgrades, and a lost generator cuts power', () => {
  const S = flat(); for (let i = 22; i < 34; i++) Sim.place(S, 'road', 19, i);
  let n = 0; while (!Sim.place(S, 'turret', 18, 22 + n)) n++; assert.equal(n, 3); assert.match(Sim.canPlace(S, 'turret', 18, 30), /electricity/);
  assert.match(Sim.upgrade(S, S.b.find(b => b.type === 'turret')), /electricity/);
  assert.equal(Sim.place(S, 'generator', 20, 23), ''); assert.equal(Sim.place(S, 'turret', 18, 30), ''); assert(S.b.filter(b => b.type === 'turret').every(b => b.on));
  Sim.demolish(S, 20, 23); assert.equal(S.b.filter(b => b.type === 'turret' && b.on).length, 3);
  Sim.place(S, 'generator', 20, 23); S.wood = 0; S.x.eco.wood = 0; Sim.step(S); assert.equal(S.b.filter(b => b.type === 'turret' && b.on).length, 3, 'no wood, no generator');
});
test('nothing works without a road', () => { const S = flat(); Sim.place(S, 'turret', 30, 30); assert(!S.b.find(b => b.type === 'turret').on); });
test('the game only ends when the home falls, however many nights pass', () => {
  const S = Sim.create(9); S.day = 60; S.timer = 0; Sim.step(S); const w = Object.values(Sim.waveFor(S)).reduce((a, b) => a + b); assert(w <= 172); while (S.phase === 'night') { S.q = []; S.e = []; Sim.step(S); } assert.equal(S.day, 61); assert.equal(S.over, null);
  S.b = S.b.filter(b => b.type === 'home'); S.u = []; S.timer = 0; run(S, 400); assert.equal(S.over, 'lost');
});
test('a saved game plays on exactly the same', () => { const a = Sim.create(77); run(a, 130); const b = Sim.load(Sim.save(a)); run(a, 20); run(b, 20); assert.equal(Sim.save(a), Sim.save(b)); });
