// Simulated players, to tune difficulty. Run: node tests/bot.js
const Sim = require('../src/sim.js'), { N, B, C } = Sim;
function player(S, style) {
  let think = 0; const count = t => S.b.filter(b => b.type === t).length, d = (x, y) => Math.hypot(x + .5 - C - 1, y + .5 - C - 1);
  // Best legal spot by score; lays road to it when it is not beside one yet
  function put(type, score) {
    let best = null; for (let y = 3; y < N - 3; y++) for (let x = 3; x < N - 3; x++) { if (Sim.canPlace(S, type, x, y)) continue; const s = score(x, y); if (s !== null && (!best || s > best[0])) best = [s, x, y]; }
    if (!best) return false; const [, x, y] = best; if (Sim.place(S, type, x, y)) return false;
    for (let i = 0; i < 30 && !Sim.roadside(S, x, y, B[type].size); i++) { // walk a road from the nearest live one
      let from = null; for (let k = 0; k < N * N; k++) if (S.x.linked[k]) { const q = Math.abs(k % N - x) + Math.abs((k / N | 0) - y); if (!from || q < from[0]) from = [q, k % N, k / N | 0]; }
      const o = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [from[1] + a, from[2] + b]).filter(([a, b]) => !Sim.canPlace(S, 'road', a, b)).sort((p, q) => Math.abs(p[0] - x) + Math.abs(p[1] - y) - Math.abs(q[0] - x) - Math.abs(q[1] - y))[0]; if (!o || Sim.place(S, 'road', ...o)) break;
    }
    return true;
  }
  return () => {
    if ((think -= Sim.DT) > 0) return; think = style.slow; if (!style.act) return; const day = S.day;
    if (count('logger') < 1) return put('logger', (x, y) => Math.min(9, Sim.inReach(S, x, y, 2, Sim.TREE)) - d(x, y) * .7);
    const cells = S.fronts.map(f => Sim.route(S, f).slice(-9, -2));
    if (count('turret') < 1) return put('turret', (x, y) => cells.flat().filter(([a, b]) => Math.hypot(a - x, b - y) < 4).length - d(x, y));
    if (Sim.spare(S) < 3 && S.x.eco.wood > .15) return put('generator', (x, y) => -d(x, y) - (Sim.roadside(S, x, y, 1) ? 0 : 5));
    if (count('miner') < 1 + day / 3) return put('miner', (x, y) => Math.min(8, Sim.inReach(S, x, y, 2, Sim.ORE)) - d(x, y) * .6);
    if (count('logger') < 1 + day / 4) return put('logger', (x, y) => Math.min(9, Sim.inReach(S, x, y, 2, Sim.TREE)) - d(x, y) * .7);
    if (count('turret') < style.turrets(day)) return put('turret', (x, y) => cells.flat().filter(([a, b]) => Math.hypot(a - x, b - y) < 4).length - d(x, y) * .8 - (Sim.roadside(S, x, y, 1) ? 0 : 3));
    if (style.drones && !count('bay')) return put('bay', (x, y) => -d(x, y) - (Sim.roadside(S, x, y, 2) ? 0 : 5));
    const bay = S.b.find(b => b.type === 'bay'); if (bay && S.u.length + bay.queue.length < 2 + day) return Sim.train(S, bay);
    const t = S.b.filter(b => Sim.upgradeCost(b)).sort((a, b) => a.level - b.level)[0]; if (t && S.metal > 120) Sim.upgrade(S, t);
  };
}
const styles = { idle: { act: false, slow: 2 }, casual: { act: true, slow: 6, turrets: d => 1 + d * .8 }, steady: { act: true, slow: 2, turrets: d => 1 + d, drones: true }, sharp: { act: true, slow: 1, turrets: d => 2 + d * 1.8, drones: true } };
for (const s in styles) {
  const out = []; for (let i = 1; i <= 6; i++) { const S = Sim.create(i * 77), go = player(S, styles[s]); while (!S.over && S.t < 3600) { Sim.step(S); go(); } out.push(`night ${S.day} (${(S.t / 60).toFixed(0)}m, ${S.b.filter(b => b.type === 'turret').length} turrets, ${S.u.length} rovers, w${S.wood | 0} m${S.metal | 0} p${S.x.eco.draw}/${S.x.eco.power})`); }
  console.log(s + '\n  ' + out.join('\n  '));
}
