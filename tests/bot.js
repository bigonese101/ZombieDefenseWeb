// Simulated players, to tune difficulty. Run: node tests/bot.js [idle|casual|steady|sharp] [minutes] [games]
const Sim = require('../src/sim.js'), { N, B, C } = Sim;
function player(S, style) {
  let think = 0; const count = t => S.b.filter(b => b.type === t).length, d = (x, y) => Math.hypot(x + .5 - C - 1, y + .5 - C - 1);
  // Best legal spot by score; runs a power line to it when nothing feeds it yet
  function put(type, score) {
    let best = null; for (let y = 3; y < N - 3; y++) for (let x = 3; x < N - 3; x++) { if (Sim.canPlace(S, type, x, y)) continue; const s = score(x, y); if (s !== null && (!best || s > best[0])) best = [s, x, y]; }
    if (!best) return false; const [, x, y] = best; if (Sim.place(S, type, x, y)) return false; const b = S.b[S.b.length - 1];
    for (let i = 0; i < 6 && b.grid < 0; i++) { let p = null; for (let k = 0; k < N * N; k++) { const px = k % N, py = k / N | 0; if (Sim.canPlace(S, 'pole', px, py) || !S.b.some(q => B[q.type].grid && q.grid >= 0 && Math.hypot(Sim.mid(q)[0] - px - .5, Sim.mid(q)[1] - py - .5) <= Sim.SPAN)) continue; const q = Math.hypot(px - x, py - y); if (!p || q < p[0]) p = [q, px, py]; } if (!p || Sim.place(S, 'pole', p[1], p[2])) break; }
    return true;
  }
  return () => {
    if ((think -= Sim.DT) > 0) return; think = style.slow; if (!style.act) return; const day = S.day;
    if (count('logger') < 1) return put('logger', (x, y) => Math.min(9, Sim.inReach(S, x, y, 2, Sim.TREE)) - d(x, y) * .7);
    const cells = S.fronts.map(f => Sim.route(S, f).slice(-9, -2));
    if (count('turret') < 1) return put('turret', (x, y) => cells.flat().filter(([a, b]) => Math.hypot(a - x, b - y) < 4).length - d(x, y));
    if (S.x.eco.power - S.x.eco.draw < 3 && S.x.eco.wood > .15) return put('generator', (x, y) => -d(x, y));
    if (count('miner') < 1 + day / 3) return put('miner', (x, y) => Math.min(8, Sim.inReach(S, x, y, 2, Sim.ORE)) - d(x, y) * .6);
    if (count('logger') < 1 + day / 4) return put('logger', (x, y) => Math.min(9, Sim.inReach(S, x, y, 2, Sim.TREE)) - d(x, y) * .7);
    if (count('turret') < style.turrets(day)) return put('turret', (x, y) => cells.flat().filter(([a, b]) => Math.hypot(a - x, b - y) < 4).length - d(x, y) * .8);
    if (style.drones && !count('bay')) return put('bay', (x, y) => -d(x, y));
    if (S.phase === 'day') Sim.sellFood(S); for (const id of ['seeds', 'laser', 'blades', 'turbo', 'plates', 'focus']) if (!Sim.techDone(S, id)) { if (!Sim.research(S, id)) return; break; }
    const farm = count('field') < 1 + day / 4 ? 'field' : day > 5 && count('greenhouse') < day / 6 ? 'greenhouse' : null; if (farm) return put(farm, (x, y) => -d(x, y));
    const bay = S.b.find(b => b.type === 'bay'); if (bay && S.u.length + bay.queue.length < 2 + day) return Sim.train(S, bay);
    const t = S.b.filter(b => Sim.upgradeCost(b)).sort((a, b) => a.level - b.level)[0]; if (t && S.metal > 120) Sim.upgrade(S, t);
  };
}
const styles = { idle: { act: false, slow: 2 }, casual: { act: true, slow: 6, turrets: d => 1 + d * .8 }, steady: { act: true, slow: 2, turrets: d => 1 + d, drones: true }, sharp: { act: true, slow: 1, turrets: d => 2 + d * 1.8, drones: true } };
for (const s in styles) if (!process.argv[2] || process.argv[2] === s) {
  const out = []; for (let i = 1; i <= (process.argv[4] || 6); i++) { const S = Sim.create(i * 77), go = player(S, styles[s]); while (!S.over && S.t < 60 * (process.argv[3] || 60)) { Sim.step(S); go(); } out.push(`night ${S.day} (${(S.t / 60).toFixed(0)}m, ${S.b.filter(b => b.type === 'turret').length} turrets, ${S.u.length} rovers, w${S.wood | 0} m${S.metal | 0} p${S.x.eco.draw}/${S.x.eco.power}, tech ${Object.entries(S.tech).map(([k, v]) => k + v).join(' ')})`); }
  console.log(s + '\n  ' + out.join('\n  '));
}
