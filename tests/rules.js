// Rule checks. Run: node tests/rules.js
const Sim = require('../src/sim.js'), assert = require('assert'); const { N, I } = Sim;
const test = (name, f) => { f(); console.log('ok  ' + name); };
const run = (S, secs) => { for (let i = 0; i < secs / Sim.DT && !S.over; i++) Sim.step(S); };
// Open ground, plenty of wood and metal, no drones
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
const all = (S, t) => S.b.filter(b => b.type === t), last = S => S.b[S.b.length - 1];
test('electricity limits building, drones and upgrades, and a lost generator cuts power', () => {
  const S = flat(); let n = 0; while (!Sim.place(S, 'turret', 17, 17 + n)) n++; assert.equal(n, 3); assert.match(Sim.canPlace(S, 'turret', 17, 22), /electricity/); assert.match(Sim.upgrade(S, all(S, 'turret')[0]), /electricity/);
  assert.equal(Sim.place(S, 'generator', 22, 22), ''); assert.equal(Sim.place(S, 'turret', 17, 22), ''); assert(all(S, 'turret').every(b => b.on)); assert.equal(Sim.upgrade(S, all(S, 'turret')[0]), '');
  Sim.demolish(S, 22, 22); assert(all(S, 'turret').filter(b => b.on).length < 4);
});
test('power needs no road: it reaches what is near a source, and power lines carry it further', () => {
  const S = flat(); S.road.fill(0); Sim.place(S, 'turret', 22, 19); assert(last(S).on, 'near the home'); Sim.place(S, 'turret', 33, 19); const far = last(S); assert(!far.on, 'too far from the home');
  Sim.place(S, 'generator', 33, 23); assert(far.on, 'near a generator'); Sim.demolish(S, 33, 23); assert(!far.on);
  Sim.place(S, 'pole', 25, 19); assert(!far.on); Sim.place(S, 'pole', 31, 19); assert(far.on, 'fed by a power line'); assert.equal(S.x.wires.length, 2); Sim.demolish(S, 25, 19); assert(!far.on, 'line cut');
  Sim.place(S, 'generator', 8, 33); assert.equal(S.x.grids, 3); for (let i = 0; i < 3; i++) Sim.place(S, 'turret', 22, 20 + i); assert.equal(S.x.eco.grids[Sim.homeOf(S).grid].power, 6, 'grids that do not touch do not share');
});
test('you can always recover from running out of wood', () => {
  for (let s = 1; s <= 40; s++) {
    const S = Sim.create(s * 13); S.timer = 1e9; S.metal = 500; S.wood = 500; for (const t of ['turret', 'turret', 'generator', 'generator', 'generator', 'generator', 'turret', 'turret', 'miner']) for (let i = 0, ok = 0; !ok && i < N * N; i++) if (S.x.cover[i] >= 0) ok = !Sim.place(S, t, i % N, i / N | 0);
    S.wood = 0; S.metal = 30; let ok = 0; for (let i = 0; !ok && i < N * N; i++) if (S.x.cover[i] >= 0 && Sim.inReach(S, i % N, i / N | 0, 2, Sim.TREE) > 5) ok = !Sim.place(S, 'logger', i % N, i / N | 0); assert(ok, 'no timber machine without wood on map ' + s); run(S, 60); assert(S.wood > 5, 'stuck without wood on map ' + s);
  }
});
test('rovers are faster on roads, and take one when it is quicker', () => {
  const time = road => { const S = flat(); S.timer = 1e9; if (road) for (let x = 6; x < 36; x++) Sim.place(S, 'road', x, 30); S.u.push({ ...Sim.create(1).u[0], x: 6.5, y: 28.5, px: 6.5, py: 28.5 }); Sim.order(S, [S.u[0].id], 34.5, 28.5); let low = 0, t = 0; while (S.u[0].path.length && t++ < 2000) { Sim.step(S); low = Math.max(low, S.u[0].y); } return [t * Sim.DT, low]; };
  const [slow] = time(false), [fast, y] = time(true); console.log(`    28 tiles: ${slow.toFixed(1)}s over grass, ${fast.toFixed(1)}s by road`); assert(y > 29.9, 'took the road'); assert(fast < slow * .72);
});
test('fields grow food by day only, greenhouses also at night, and the family eats', () => {
  const S = flat(); S.timer = 1e9; run(S, 50); assert(S.food < 27 && S.food > 25); Sim.place(S, 'field', 15, 19); run(S, 40); assert(S.food > 38, 'one harvest');
  const T = flat(); Sim.place(T, 'field', 15, 19); Sim.place(T, 'greenhouse', 15, 16); T.timer = 0; Sim.step(T); T.q = [{ at: 1e9 }]; run(T, 30); assert.equal(T.b.find(b => b.type === 'field').rate, 0); assert(T.food > 40, 'greenhouse harvest at night');
});
test('extra food sells for gold by day only, and the family keeps its store', () => {
  const S = flat(); S.food = 70.5; assert.equal(Sim.sellFood(S), ''); assert.equal(S.gold, 50); assert(S.food >= 20); assert.match(Sim.sellFood(S), /Nothing/); S.phase = 'night'; S.food = 99; assert.match(Sim.sellFood(S), /by day/);
});
test('gold buys tech: lasers hit harder, burn through armour, and can be improved again', () => {
  const S = flat(); assert.match(Sim.research(S, 'laser'), /gold/); S.gold = 1000; assert.match(Sim.research(S, 'focus'), /first/); Sim.place(S, 'turret', 22, 19); const b = last(S), was = Sim.turretStats(S, b).dmg; Sim.place(S, 'fence', 22, 25); const hp = last(S).hp;
  assert.equal(Sim.research(S, 'laser'), ''); assert.equal(S.gold, 860); assert(Sim.turretStats(S, b).dmg === was * 1.5); assert.match(Sim.research(S, 'laser'), /already/); assert.equal(Sim.research(S, 'focus'), ''); assert(Sim.techCost(S, 'focus') > 110); Sim.research(S, 'mesh'); assert.equal(last(S).hp, hp * 1.6);
  S.timer = 1e9; S.e.push({ id: 9999, type: 'wader', x: 25, y: 19.5, hp: 500, max: 500, cd: 1, ox: 0, oy: 0, born: 0 }); run(S, 5); assert(!S.shots.some(p => p.dmg > 9)); assert(!S.e.length || S.e[0].hp < 460);
});
test('a hungry family stops mending and shooting', () => { const S = flat(), h = Sim.homeOf(S); S.food = 0; h.hp = 500; S.timer = 1e9; run(S, 10); assert.equal(h.hp, 500); S.food = 50; run(S, 10); assert(h.hp > 500); });
test('waders cross rivers and reach the home on 60 maps, but never cross mountains', () => {
  let wet = 0; for (let s = 1; s <= 60; s++) {
    const S = Sim.create(s * 31); assert(!Sim.waveFor(S, 7).wader && Sim.waveFor(S, 8).wader); S.day = 7; S.timer = 0; Sim.step(S); S.q = []; Sim.step(S); assert.equal(S.day, 8); assert(S.wade); S.u = []; const h = Sim.homeOf(S); h.hp = 1e9; h.cd = 1e9; let crossed = false, hit = false;
    S.timer = 0; Sim.step(S); S.q = S.q.filter(z => z.type === 'wader'); for (let i = 0; i < 2400 && !hit; i++) { Sim.step(S); for (const e of S.e) { const t = S.tiles[I(e.x | 0, e.y | 0)]; assert(t !== Sim.ROCK && t !== Sim.ORE, 'in the mountains'); if (t === Sim.WATER) crossed = true; } hit = h.hp < 1e9; } assert(hit, 'never arrived on map ' + s * 31); wet += crossed;
  } console.log(`    crossed water on ${wet} of 60 maps`); assert(wet > 50);
});
test('the game only ends when the home falls, however many nights pass', () => {
  const S = Sim.create(9); S.day = 60; S.timer = 0; Sim.step(S); const w = Object.values(Sim.waveFor(S)).reduce((a, b) => a + b); assert(w <= 184) /* the crowd limit of 170, plus rounding and up to 12 waders */; while (S.phase === 'night') { S.q = []; S.e = []; Sim.step(S); } assert.equal(S.day, 61); assert.equal(S.over, null);
  S.b = S.b.filter(b => b.type === 'home'); S.u = []; S.timer = 0; run(S, 400); assert.equal(S.over, 'lost');
});
test('a saved game plays on exactly the same', () => { const a = Sim.create(77); run(a, 130); const b = Sim.load(Sim.save(a)); run(a, 20); run(b, 20); assert.equal(Sim.save(a), Sim.save(b)); });
