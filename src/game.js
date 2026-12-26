// Zombie Defense page: drawing, input, sound and panels around the simulation.
{
  const { N, B, BUILD, BARS, U, E, I } = Sim, { TW, TH } = Art, $ = id => document.getElementById(id);
  // The map can be turned in quarter steps. Rules use map coordinates; only the drawing is turned.
  let rot = 0;
  const V = (x, y) => [[x, y], [N - y, x], [N - x, N - y], [y, N - x]][rot], unV = (x, y) => [[x, y], [y, N - x], [N - x, N - y], [N - y, x]][rot];
  const P = (x, y, z = 0) => Art.P(...V(x, y), z);
  const corner = (x, y, s = 1) => [[x, y], [N - y - s, x], [N - x - s, N - y - s], [y, N - x - s]][rot]; // the tile corner that is furthest back
  const depth = b => { const s = B[b.type].size, [x, y] = corner(b.x, b.y, s); return x + y + s; };
  const facing = u => rot === 0 ? u.dir : rot === 2 ? -u.dir : (rot === 1 ? -1 : 1) * (u.dir2 || 1);
  const toward = (x, y, a) => { if (!a) return null; const p = P(x, y), q = P(x + a[0], y + a[1]); return [q[0] - p[0], q[1] - p[1]]; }; // map direction to screen direction
  const cv = $('world'), ctx = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let S = null, playing = false, speed = 1, lastSpeed = 1, tool = null, sel = null, hover = null, drag = null, acc = 0, clock = 0, last = 0, picked = new Set();
  let cam = { x: 0, y: N * TH, z: 1.35 }, ground, objs = [], parts = [], family = [], rings = [], routes = [], dusk = 0, shake = 0, wasNight = false, dirty = true, ghostly = false;
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { } }, del(k) { try { localStorage.removeItem(k); } catch { } } };
  const SAVE = 'zombie-defense.save', BEST = 'zombie-defense.best', MUTE = 'zombie-defense.mute';

  // ---- Icons ----------------------------------------------------------------
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICON = {
    wood: svg('<path d="M4 15 16 7l4 4-12 9z" fill="#9b6a45"/><circle cx="6" cy="17.5" r="3.4" fill="#e6c48e"/><circle cx="6" cy="17.5" r="1.4" fill="#a87a48"/>'),
    metal: svg('<path d="m3 16 3-6h12l3 6z" fill="#dfe6e4"/><path d="M3 16h18v3H3z" fill="#8d9a9c"/><path d="m7 9 2-4h6l2 4z" fill="#b9c4c4"/>'),
    power: svg('<path d="M14 2 5 14h6l-1 8 9-12h-6z" fill="#ffd23f"/>'),
    food: svg('<path d="M12 22V9" stroke="#d8a72f" stroke-width="2"/><g fill="#f3cc4c"><ellipse cx="12" cy="5" rx="2.4" ry="4"/><ellipse cx="8" cy="10" rx="2" ry="3.6" transform="rotate(-30 8 10)"/><ellipse cx="16" cy="10" rx="2" ry="3.6" transform="rotate(30 16 10)"/><ellipse cx="8" cy="16" rx="2" ry="3.6" transform="rotate(-30 8 16)"/><ellipse cx="16" cy="16" rx="2" ry="3.6" transform="rotate(30 16 16)"/></g>'),
    gold: svg('<ellipse cx="12" cy="15.5" rx="9" ry="5.5" fill="#b8791f"/><ellipse cx="12" cy="12" rx="9" ry="5.5" fill="#ffd46b"/><ellipse cx="12" cy="12" rx="5" ry="2.8" fill="#e5a836"/>'),
    remove: svg('<path d="m5 5 14 14M19 5 5 19" stroke="#ff9a80" stroke-width="4" stroke-linecap="round"/>'),
  };
  const KEYS = '1234567890-';
  const costText = c => Object.entries(c).map(([k, v]) => `${v} ${k}`).join(', ');

  // ---- Sound: small synthesized effects --------------------------------------
  let ac = null, noise = null, muted = store.get(MUTE) === '1'; const quiet = {};
  function audio() {
    if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => { }); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch { ac = null; }
  }
  function tone(f, len, { type = 'triangle', vol = .12, to = f, at = 0 } = {}) {
    if (!ac || muted) return; const t = ac.currentTime + at, o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vol, t + .008); a.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + len + .02);
  }
  function hiss(len, freq, vol = .12, q = 1) {
    if (!ac || muted) return; const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), a = ac.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(f).connect(a).connect(ac.destination); s.start(t, Math.random() * .5); s.stop(t + len);
  }
  const SFX = {
    built() { tone(210, .08, { to: 130, vol: .14 }); hiss(.08, 1800, .06); }, razed() { hiss(.3, 400, .14); }, shot() { hiss(.05, 1500, .09, .8); tone(190, .05, { to: 70, vol: .05 }); }, clash() { hiss(.07, 3000, .06, 3); },
    thud() { tone(110, .12, { to: 55, vol: .12 }); }, slain() { tone(170, .22, { type: 'sawtooth', to: 60, vol: .035 }); }, ruined() { hiss(.6, 260, .3); tone(80, .5, { to: 30, vol: .2 }); }, trained() { tone(520, .09, { type: 'square', vol: .03 }); tone(780, .12, { type: 'square', at: .1, vol: .03 }); },
    night() { for (let i = 0; i < 3; i++) tone(330, .7, { type: 'sawtooth', to: 520, at: i * .8, vol: .045 }); }, dawn() { [392, 494, 587, 784].forEach((f, i) => tone(f, .45, { at: i * .14, vol: .07 })); }, lost() { [294, 262, 220, 147].forEach((f, i) => tone(f, .9, { at: i * .32, vol: .1 })); },
    beam() { tone(1500, .11, { type: 'sawtooth', to: 420, vol: .022 }); }, harvest() { [330, 440].forEach((f, i) => tone(f, .1, { at: i * .07, vol: .05 })); }, sold() { [988, 1319].forEach((f, i) => tone(f, .16, { type: 'square', at: i * .08, vol: .03 })); }, tech() { [523, 659, 988].forEach((f, i) => tone(f, .3, { at: i * .1, vol: .07 })); },
    no() { tone(150, .12, { type: 'square', vol: .035, to: 110 }); }, order() { tone(660, .06, { vol: .05 }); }, bonus() { tone(784, .15, { vol: .06 }); }, short() { [440, 440].forEach((f, i) => tone(f, .14, { type: 'square', at: i * .2, vol: .04, to: 300 })); },
  };
  function sfx(k) { const n = performance.now(); if (quiet[k] > n) return; quiet[k] = n + 60; SFX[k]?.(); }

  // ---- Game start, saving ----------------------------------------------------
  function paintGround() { const o = { seed: S.seed, tiles: [] }; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) o.tiles[I(...corner(x, y))] = S.tiles[I(x, y)]; ground = Art.ground(o, Math.min(1.5, devicePixelRatio || 1)); }
  const look = (x, y) => { [cam.x, cam.y] = P(x, y); };
  function turn(d) { const [x, y] = toWorld(innerWidth / 2, innerHeight / 2); rot = (rot + d + 4) % 4; look(x, y); hover = null; paintGround(); dirty = true; sfx('order'); }
  function seeThrough() { ghostly = !ghostly; $('ghost').setAttribute('aria-pressed', ghostly); }
  function open(state) {
    S = state; rot = 0; paintGround(); sel = tool = null; picked.clear(); parts = []; dirty = true; wasNight = S.phase === 'night'; dusk = +wasNight; acc = 0; look(Sim.C + 1, Sim.C + 1); cam.z = innerWidth < 760 ? .95 : 1.35;
    family = [0, 1, 2, 3].map(who => ({ who, type: 'family', x: Sim.C + 1.9, y: Sim.C + 2.2, dir: 1, wait: who * 1.5, out: false }));
  }
  function begin(state) { open(state); playing = true; $('veil').hidden = true; $('hud').hidden = false; $('goals').hidden = false; dock(); setSpeed(1); panels(); cv.focus({ preventScroll: true }); }
  const keepSave = () => { if (playing && S && !S.over) store.set(SAVE, Sim.save(S)); };
  addEventListener('pagehide', keepSave); document.addEventListener('visibilitychange', () => { if (document.hidden) { keepSave(); if (playing && speed) setSpeed(0); } });

  // ---- Screens ---------------------------------------------------------------
  const veil = (html, solid) => { $('veil').hidden = false; $('veil').className = solid ? 'solid' : ''; $('card').className = html.includes('id="tech"') ? 'wide' : ''; $('card').innerHTML = html; $('card').querySelector('button.main')?.focus({ preventScroll: true }); };
  function title() {
    playing = false; $('hud').hidden = true; let info = null; const saved = store.get(SAVE), best = +store.get(BEST) || 0; try { info = saved && JSON.parse(saved); } catch { }
    veil(`<h1>Zombie Defense</h1><p>Your family, your land, your machines. Build by day. They come at dark, from wherever the mountains and rivers let them through.</p>
      <div class="row">${info ? `<button class="main" id="cont">Continue day ${+info.day || 1}</button>` : ''}<button class="${info ? '' : 'main'}" id="new">New homestead</button><button id="how">How to play</button></div>${best ? `<p>Your best: ${best} night${best > 1 ? 's' : ''} survived.</p>` : ''}`);
    $('new').onclick = () => { audio(); begin(Sim.create(Math.random() * 1e9 | 0)); keepSave(); }; $('how').onclick = () => how(title);
    if (info) $('cont').onclick = () => { audio(); try { begin(Sim.load(saved)); } catch { store.del(SAVE); title(); } };
  }
  function how(back) {
    veil(`<div class="sheet"><h2>How to play</h2><dl>
      <dt>Goal</dt><dd>Keep your family’s home standing for as many nights as you can. The nights never stop.</dd>
      <dt>Power</dt><dd>Machines, turrets and drones all use electricity. Your home and each generator feed whatever stands near them. To carry it further, run power lines. Generators burn wood.</dd>
      <dt>Resources</dt><dd>Timber machines cut wood beside trees, and cost no wood to build. Mining rigs dig metal beside orange-veined ore.</dd>
      <dt>Food</dt><dd>Crop fields grow by day, greenhouses day and night. Your family eats first. If food runs out, the home stops mending and shooting.</dd>
      <dt>Gold</dt><dd>Press <kbd>T</kbd> by day to sell extra food, and to spend the gold on tech such as laser turrets.</dd>
      <dt>Defend</dt><dd>Red trails show tonight’s main attacks. From night 3 a few strays also come from anywhere open. From night 8 huge waders cross the rivers, and a blue trail shows their way.</dd>
      <dt>Drones</dt><dd>Press <kbd>E</kbd> to select them all, or click one, or drag a box. Then click where they should go, or click a zombie. They drive much faster on roads.</dd>
      <dt>Upgrade</dt><dd>Click a turret, then Upgrade, or press <kbd>U</kbd>.</dd>
      <dt>Look around</dt><dd><kbd>Q</kbd> <kbd>R</kbd> turn the map, <kbd>V</kbd> sees through buildings. WASD, arrow keys or two-finger scroll to move. Mouse wheel, pinch or <kbd>[</kbd> <kbd>]</kbd> to zoom.</dd>
      <dt>Keys</dt><dd><kbd>Space</kbd> pause, <kbd>F</kbd> faster, <kbd>X</kbd> remove, <kbd>H</kbd> go home, <kbd>Esc</kbd> cancel. You can build while paused.</dd></dl>
      <div class="row"><button class="main" id="back">Got it</button></div></div>`, true); $('back').onclick = back;
  }
  function menu() {
    if (!playing || S.over) return; if (speed) setSpeed(0); keepSave();
    veil(`<div class="sheet"><h2>Paused</h2><p>Day ${S.day}. ${S.stats.slain} zombies stopped. Your homestead is saved in this browser.</p><div class="row"><button class="main" id="go">Keep playing</button><button id="how">How to play</button><button id="mute"></button><button id="quit">Quit to title</button></div></div>`, true);
    const label = () => $('mute').textContent = 'Sound: ' + (muted ? 'off' : 'on'); label();
    $('go').onclick = resume; $('how').onclick = () => how(menu); $('quit').onclick = () => { title(); showOff(); }; $('mute').onclick = () => { muted = !muted; store.set(MUTE, muted ? '1' : '0'); audio(); label(); };
  }
  // Selling food and buying tech. The game waits while this is open
  function trade() {
    if (!playing || S.over) return; if (speed) setSpeed(0); const n = Sim.extraFood(S), day = S.phase === 'day';
    veil(`<div class="sheet"><h2>Trade and tech</h2><div id="sell"><p><b>${S.food | 0} food, ${S.gold | 0} gold.</b> ${day ? `Your family keeps ${Sim.KEEP} food. The buyer pays 1 gold for each extra one.` : 'The buyer only comes by day.'}</p><button id="sellnow" class="${n && day ? 'main' : ''}" ${n && day ? '' : 'disabled'}>${n && day ? `Sell ${n} food for ${n} gold` : 'Nothing to sell now'}</button><label><input type="checkbox" id="auto" ${S.autosell ? 'checked' : ''}>Sell extra food every morning</label></div>
      <div id="tech">${Object.entries(Sim.TECH).map(([id, t]) => { const lv = S.tech[id] || 0, c = Sim.techCost(S, id), lock = t.needs && !S.tech[t.needs]; return `<div><p><b>${t.name}${t.more && lv ? `, level ${lv}` : ''}</b>${t.desc}</p>${Sim.techDone(S, id) ? '<i>Installed</i>' : `<button data-tech="${id}" class="${!lock && S.gold >= c ? 'main' : ''}" ${lock || S.gold < c ? 'disabled' : ''}>${lock ? 'Needs lasers' : c + ' gold'}</button>`}</div>`; }).join('')}</div>
      <div class="row"><button id="close">Back to the game</button></div></div>`, true);
    const did = why => { if (why) refuse(why); events(); trade(); panels(); };
    $('sellnow').onclick = () => { audio(); did(Sim.sellFood(S)); }; $('auto').onchange = e => { S.autosell = e.target.checked; }; $('close').onclick = resume; $('tech').onclick = e => { const id = e.target.closest('[data-tech]')?.dataset.tech; if (id) { audio(); did(Sim.research(S, id)); } };
  }
  const resume = () => { $('veil').hidden = true; setSpeed(lastSpeed || 1); cv.focus({ preventScroll: true }); };
  function ending() {
    store.del(SAVE); const n = S.day - 1, best = +store.get(BEST) || 0; if (n > best) store.set(BEST, n);
    veil(`<div class="sheet"><h2>Your home has fallen</h2><p>Your family held out for ${n} night${n === 1 ? '' : 's'} and stopped ${S.stats.slain} zombies.${n > best && best ? ' That’s your new best.' : best ? ` Your best is ${best}.` : ''}</p><div class="row"><button class="main" id="again">New homestead</button><button id="retry">Same land again</button></div></div>`, true);
    $('retry').onclick = () => begin(Sim.create(S.seed)); $('again').onclick = () => begin(Sim.create(Math.random() * 1e9 | 0));
  }
  function say(t, cls = '') { const box = $('say'); if ([...box.children].some(c => c.textContent === t)) return; const d = document.createElement('div'); d.textContent = t; d.className = cls; box.append(d); while (box.children.length > 3) box.firstChild.remove(); setTimeout(() => d.remove(), cls === 'big' ? 3000 : 2600); }
  const refuse = why => { say(why, 'bad'); sfx('no'); };
  function setSpeed(n) { if (n) lastSpeed = n; speed = n; for (const k of [0, 1, 2, 4]) $('s' + k).setAttribute('aria-pressed', k === n); }

  // ---- Panels ----------------------------------------------------------------
  function dock() {
    const d = $('dock'); if (d.children.length) return;
    BUILD.forEach((t, i) => {
      const b = document.createElement('button'), c = document.createElement('canvas'), big = B[t].size > 1, sp = Art.sprite(t === 'turret' ? 'turretIcon' : t, B[t].grow ? 3 : 0), k = big ? .74 : t === 'pole' ? 1 : 1.32; c.width = 120; c.height = 96;
      c.getContext('2d').drawImage(sp.c, 60 - sp.ox * k, (big ? 42 : t === 'pole' ? 60 : 54) - sp.oy * k, sp.w * k, sp.h * k);
      b.id = 'b-' + t; b.title = `${B[t].name}: ${costText(B[t].cost)}${B[t].draw ? `, uses ${B[t].draw} power` : ''}`; b.append(c, B[t].name); b.insertAdjacentHTML('beforeend', `<kbd>${KEYS[i]}</kbd>`); b.onclick = () => pickTool(tool === t ? null : t); d.append(b);
    });
    const x = document.createElement('button'); x.id = 'b-x'; x.title = 'Remove a building or road and get part of its cost back'; x.innerHTML = ICON.remove + 'Remove<kbd>X</kbd>'; x.onclick = () => pickTool(tool === 'x' ? null : 'x'); d.append(x);
  }
  function pickTool(t) { tool = t; if (t) { sel = null; picked.clear(); } panels(); cv.focus({ preventScroll: true }); }
  const has = (t, n = 1) => S.b.filter(b => b.type === t && b.on).length >= n;
  const GOALS = [
    ['logger', 'Place a timber machine', 'Beside trees, inside the yellow area that has power', () => has('logger')],
    ['turret', 'Build a sentry turret', 'Close to the red trail, where there is power', () => has('turret')],
    ['army', 'Move your rovers', 'Press E, then click the map', () => S.goals.army],
    ['generator', 'Build a generator', 'More power means more machines', () => has('generator')],
    ['miner', 'Set up a mining rig', 'Beside the orange-veined ore, where there is power', () => has('miner')],
    ['night', 'Survive the first night', 'Zombies stop at nothing but a wall or a bullet', () => S.day > 1],
    ['field', 'Plant a crop field', 'Your family needs food', () => has('field')],
    ['tech', 'Buy your first tech', 'Press T to sell extra food for gold', () => Object.keys(S.tech).length > 0],
    ['trained', 'Build a new rover', 'You need a drone bay first', () => S.goals.trained],
  ];
  const shown = new Map(), put = (el, h) => { if (shown.get(el) !== h) { shown.set(el, h); el.innerHTML = h; } };
  function panels() {
    if (!S || !playing) return; const e = S.x.eco, night = S.phase === 'night', rate = v => `<i>${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}/s</i>`, left = e.power - e.draw, most = Sim.spare(S);
    put($('res'), [['wood', S.wood | 0, rate(e.wood), e.wood < 0, 'Wood'], ['metal', S.metal | 0, rate(e.metal), 0, 'Metal'], ['food', S.food | 0, rate(e.food), S.food < 8, 'Food. Your family eats a little all the time'], ['gold', S.gold | 0, '', 0, 'Gold, from selling extra food'], ['power', `${e.draw}/${e.power}`, `<i>${e.short ? 'some places short' : left + ' power free'}</i>`, e.short, 'Electricity in use, out of what you make']].map(([k, v, r, bad, t]) => `<span class="r${bad ? ' bad' : ''}" title="${t}">${ICON[k]}<b>${v}</b>${r}</span>`).join(''));
    document.documentElement.style.setProperty('--top', $('top').offsetHeight + 'px'); document.body.classList.toggle('night', night); const more = S.q.length + S.e.length, t = Math.max(0, Math.ceil(S.timer));
    $('when').textContent = night ? `Night ${S.day}: ${more} left` : `Day ${S.day}: ${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`; $('bar').firstChild.style.width = (night ? more / (S.total || 1) : S.timer / Sim.dayLength(S.day)) * 100 + '%';
    const ok = GOALS.map(a => S.goals[a[0]] ||= a[3]() ? 1 : 0), now = ok.findIndex(x => !x); $('goals').hidden = now < 0; put($('goals').lastElementChild, GOALS.map((a, i) => `<li class="${ok[i] ? 'ok' : i === now ? 'now' : ''}">${a[1]}<small>${a[2]}</small></li>`).join(''));
    const w = Sim.waveFor(S), seen = S.day > 1 ? Sim.waveFor(S, S.day - 1) : {}, k = S.fronts.length; $('wave').firstElementChild.textContent = night ? 'Under attack' : 'Coming tonight';
    put($('wave').children[1], Object.entries(w).map(([k, n]) => `<p><b>${n} ${n > 1 ? E[k].plural : E[k].name}</b>${seen[k] ? '' : `<br><small>${E[k].desc}</small>`}</p>`).join('') + `<p><small>From ${k} direction${k > 1 ? 's' : ''}, marked in red${Sim.strays(S.day) ? ', plus strays from anywhere open' : ''}.${w.wader ? ' The blue trail is the wader’s, through the water.' : ''}</small></p>`);
    $('trade').classList.toggle('hot', Object.keys(Sim.TECH).some(id => !Sim.techDone(S, id) && (!Sim.TECH[id].needs || S.tech[Sim.TECH[id].needs]) && Sim.techCost(S, id) <= S.gold + (night ? 0 : Sim.extraFood(S)))); $('early').hidden = night; $('early').textContent = `Start the night now, +${Sim.earlyBonus(S)} metal`;
    for (const t of BUILD) { const b = $('b-' + t); b.setAttribute('aria-pressed', tool === t); b.classList.toggle('poor', !Sim.canPay(S, B[t].cost) || (B[t].draw || 0) > most); } $('b-x').setAttribute('aria-pressed', tool === 'x');
    $('army').hidden = !S.u.length || !!tool; put($('all'), `Select all ${S.u.length} rover${S.u.length > 1 ? 's' : ''} <kbd>E</kbd>`); $('all').setAttribute('aria-pressed', picked.size > 0 && picked.size === S.u.length);
    info();
  }
  function info() {
    const el = $('info'); let h = ''; if (sel && !S.b.includes(sel)) sel = null; for (const id of picked) if (!S.u.some(u => u.id === id)) picked.delete(id);
    const act = (a, label, cost, off, main) => `<button data-a="${a}" ${off ? 'disabled' : ''} class="${main ? 'main' : ''}">${label}${cost ? `<small>${cost}</small>` : ''}</button>`;
    if (tool === 'x') h = '<h2>Remove</h2><p>Click a building or road to take it down. You get back up to 60% of its cost.</p>';
    else if (tool) { const d = B[tool]; h = `<h2>${d.name}</h2><p class="cost">${costText(d.cost)}${d.draw ? `, uses ${d.draw} power` : ''}</p><p>${d.desc}</p>`; }
    else if (sel) {
      const b = sel, d = B[b.type], m = Sim.maxHp(b), up = Sim.upgradeCost(b); h = `<h2>${d.name}${b.type === 'turret' ? `, level ${b.level} of ${Sim.MAX_LEVEL}` : ''}</h2><div class="hp"><div style="width:${Math.round(b.hp / m * 100)}%"></div></div>`;
      if (b.grid < 0) { if (d.draw) h += '<p class="warn">Nothing here brings electricity. Build a generator close by, or run a power line to it.</p>'; } else if (b.type === 'generator' && !b.on) h += '<p class="warn">Out of wood, so it has stopped. Build a timber machine: it costs no wood.</p>'; else if (d.draw && !b.on) h += '<p class="warn">Not enough electricity. Build a generator.</p>';
      if (b.type === 'home') h += '<p>Your family of four lives here. If it falls, the game is over.</p><p>Makes 6 power for what is close by, and shoots at zombies close by.</p>'; if (b.type === 'generator') h += '<p>Makes ' + Sim.genPower(S) + ' power for everything within 4 tiles. Burns 0.12 wood a second.</p>'; if (b.type === 'pole') h += `<p>${b.on ? 'Live.' : 'Not joined to a generator or your home yet.'} Joins poles up to ${Sim.SPAN} tiles off and feeds what is within 3.</p>`; if (b.type === 'logger' || b.type === 'miner') h += `<p>Brings in ${(b.rate || 0).toFixed(1)} ${b.type === 'logger' ? 'wood' : 'metal'} a second.</p>`; if (d.grow) h += `<p>${b.rate ? `Next harvest: ${Sim.yieldOf(S, b)} food in ${Math.ceil((1 - (b.ripe || 0)) * d.grow)}s.` : S.phase === 'night' && d.sun ? 'Resting until daylight.' : 'Not growing.'}</p>`; if (b.type === 'home' && S.food <= 0) h += '<p class="warn">Your family is hungry, so nobody is mending or guarding the house. Plant a crop field.</p>'; if (BARS.includes(b.type)) h += `<p>${d.desc}</p>`;
      if (b.type === 'turret') { const s = Sim.turretStats(S, b); h += `<p>${Math.round(s.dmg)} damage every ${s.rate.toFixed(2)}s, reach ${s.range.toFixed(1)}. Uses ${Sim.drawOf(b)} power.</p>`; if (up) { const q = Sim.turretStats(S, { level: b.level + 1 }); h += `<p>Next level: ${Math.round(q.dmg)} damage, reach ${q.range.toFixed(1)}, 1 more power.</p>`; } }
      if (b.grid >= 0 && !BARS.includes(b.type)) { const g = S.x.eco.grids[b.grid]; h += `<p>Power in this area: ${g.draw} used of ${g.power}.</p>`; }
      h += '<div class="row">'; if (b.type === 'bay') h += act('train', 'Build a rover', costText(U.rover.cost) + ', 1 power', false, true); if (up) h += act('up', `Upgrade to level ${b.level + 1}`, costText(up), !Sim.canPay(S, up) || Sim.spare(S, b.grid) < 1, true); if (b.type !== 'home') h += act('raze', 'Remove'); h += '</div>';
      if (b.type === 'bay') h += `<p style="margin-top:8px">${b.queue.length ? `Building ${b.queue.length} (next in ${Math.max(0, Math.ceil(U.rover.train - b.prog))}s)` : 'Right-click the map to set where new rovers gather.'}</p>`;
    } else if (picked.size) {
      const us = S.u.filter(u => picked.has(u.id)); h = `<h2>${us.length} rover${us.length > 1 ? 's' : ''} selected</h2><div class="hp"><div style="width:${Math.round(us.reduce((a, u) => a + u.hp, 0) / us.length / Sim.roverHp(S) * 100)}%"></div></div>${us.some(u => !u.on) ? '<p class="warn">Short of electricity, so they fire at half speed.</p>' : ''}<p><b>Click the map</b> to send them there, or click a zombie to attack it.</p><div class="row">${act('home', 'Back to the house')}${act('drop', 'Done')}</div>`;
    }
    el.hidden = !h; if (h) put(el, h);
  }
  $('info').addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; audio(); let why = '';
    if (a === 'drop') picked.clear(); else if (a === 'home') { Sim.order(S, [...picked], Sim.C + 1, Sim.C + 2.7); sfx('order'); } else if (a === 'up') why = Sim.upgrade(S, sel); else if (a === 'raze') { why = Sim.demolish(S, sel.x, sel.y); sel = null; } else if (a === 'train') { why = Sim.train(S, sel); if (!why) sfx('order'); }
    if (why) refuse(why); dirty = true; panels();
  });

  // ---- Input -----------------------------------------------------------------
  const toWorld = (sx, sy) => { const a = ((sx - innerWidth / 2) / cam.z + cam.x) / TW, b = ((sy - innerHeight / 2) / cam.z + cam.y) / TH; return unV((a + b) / 2, (b - a) / 2); };
  const toScreen = (x, y, z = 0) => { const [a, b] = P(x, y, z); return [(a - cam.x) * cam.z + innerWidth / 2, (b - cam.y) * cam.z + innerHeight / 2]; };
  const zoomAt = (f, sx = innerWidth / 2, sy = innerHeight / 2) => { const z = Math.min(2.6, Math.max(.45, cam.z * f)), k = 1 / cam.z - 1 / z; cam.x += (sx - innerWidth / 2) * k; cam.y += (sy - innerHeight / 2) * k; cam.z = z; };
  const clampCam = () => { cam.x = Math.max(-N * TW * .85, Math.min(N * TW * .85, cam.x)); cam.y = Math.max(40, Math.min(N * TH * 2 - 40, cam.y)); };
  const anchor = (t, wx, wy) => { const s = t && t !== 'x' ? B[t].size : 1; return [Math.floor(wx - (s - 1) / 2), Math.floor(wy - (s - 1) / 2)]; };
  const unitAt = (list, sx, sy, r) => { let best = null, q = r; for (const u of list) { const [x, y] = toScreen(u.x, u.y, 9), d = Math.hypot(x - sx, y - sy) / cam.z; if (d < q) { q = d; best = u; } } return best; };
  const TALL = { home: 56, bay: 34, turret: 42, miner: 50, logger: 30, pole: 54, generator: 32, fence: 22, gate: 28, field: 6, greenhouse: 34 };
  function buildingAt(sx, sy, peek) { // click on what is seen: test the drawn height, nearest first. Clicking again picks what stands behind
    const hits = S.b.filter(b => { const s = B[b.type].size, [x, y] = toScreen(b.x + s / 2, b.y + s / 2), dx = Math.abs(sx - x) / cam.z, dy = (sy - y) / cam.z; return dx < s * TW * .9 && dy < s * TH * (1 - dx / (s * TW)) && dy > -TALL[b.type] - s * TH * (1 - dx / (s * TW)) * .5; }).sort((a, b) => depth(b) - depth(a));
    return hits[peek ? 0 : (hits.indexOf(sel) + 1) % hits.length] || null;
  }
  function useTool(x, y, again) {
    const hadRoad = tool === 'fence' && Sim.inside(x, y) && S.road[I(x, y)], why = tool === 'x' ? Sim.demolish(S, x, y) : Sim.place(S, tool, x, y);
    if (why) { if (!again) refuse(why); } else { dirty = true; if (tool === 'x') sfx('razed'); if (hadRoad) say(`That barrier blocks a road. Put a gate (${KEYS[BUILD.indexOf('gate')]}) there to let rovers through`); } panels();
  }
  function muster() { tool = sel = null; picked = new Set(S.u.map(u => u.id)); if (!S.u.length) refuse('No drones left. Build a drone bay'); panels(); cv.focus({ preventScroll: true }); }
  function command(sx, sy) {
    const foe = unitAt(S.e, sx, sy, 20), [x, y] = foe ? [foe.x, foe.y] : toWorld(sx, sy); if (x < 0 || y < 0 || !Sim.inside(x | 0, y | 0)) return;
    if (picked.size) { S.goals.army = 1; if (!Sim.order(S, [...picked], x, y, foe ? foe.id : 0)) say('Something is in the way. They’ll get as close as they can'); rings.push({ x, y, t: 0, c: foe ? '#ff5b3a' : '#f3f3e4' }); sfx('order'); }
    else if (sel?.type === 'bay') { sel.rally = [x, y]; rings.push({ x, y, t: 0, c: '#ffd23f' }); sfx('order'); }
  }
  // Dragging a power line: walk along with the pointer and drop a pole at the last good tile before the wire would be too long
  function runLine(x, y) {
    let [cx, cy] = drag.cur || [drag.x, drag.y];
    while (cx !== x || cy !== y) {
      if (Math.abs(x - cx) > Math.abs(y - cy)) cx += Math.sign(x - cx); else cy += Math.sign(y - cy);
      if (Math.hypot(cx - drag.x, cy - drag.y) > Sim.SPAN && drag.ok) { const [a, b] = drag.ok; useTool(a, b, true); drag.x = a; drag.y = b; drag.ok = null; }
      if (Math.hypot(cx - drag.x, cy - drag.y) <= Sim.SPAN && !Sim.canPlace(S, 'pole', cx, cy)) drag.ok = [cx, cy];
    }
    drag.cur = [x, y];
  }
  const touches = new Map(), held = new Set(); let pinch = 0;
  cv.addEventListener('pointerdown', e => {
    if (!playing) return; audio(); cv.focus({ preventScroll: true }); try { cv.setPointerCapture(e.pointerId); } catch { } const touch = e.pointerType === 'touch', x = e.clientX, y = e.clientY; hover = toWorld(x, y);
    if (touch) { touches.set(e.pointerId, [x, y]); if (touches.size === 2) { drag = null; const [a, b] = [...touches.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); return; } }
    if (e.button === 1 || e.button === 0 && held.has(' ')) { drag = { kind: 'pan', x, y }; e.preventDefault(); return; }
    if (e.button === 2 || e.button === 0 && e.ctrlKey) { if (tool) pickTool(null); else command(x, y); return; } if (e.button) return;
    if (tool && !touch) { const [a, b] = anchor(tool, ...hover); useTool(a, b); drag = { kind: 'paint', x: a, y: b }; } else drag = { kind: touch ? 'tap' : 'box', x, y, x0: x, y0: y, far: false, add: e.shiftKey };
  });
  cv.addEventListener('pointermove', e => {
    if (!playing) return; hover = toWorld(e.clientX, e.clientY);
    if (touches.has(e.pointerId)) { touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoomAt(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; return; } }
    if (!drag) return;
    if (drag.kind === 'paint') {
      const [x, y] = anchor(tool, ...hover); if (tool === 'pole') { runLine(x, y); return; } // dragging spaces the poles out
      if (!['road', 'fence', 'x'].includes(tool)) return; while (drag.x !== x || drag.y !== y) { if (Math.abs(x - drag.x) > Math.abs(y - drag.y)) drag.x += Math.sign(x - drag.x); else drag.y += Math.sign(y - drag.y); useTool(drag.x, drag.y, true); } return; }
    if (Math.hypot(e.clientX - (drag.x0 ?? drag.x), e.clientY - (drag.y0 ?? drag.y)) > 6) drag.far = true;
    if (drag.kind === 'pan' || drag.kind === 'tap' && drag.far) { cam.x -= (e.clientX - drag.x) / cam.z; cam.y -= (e.clientY - drag.y) / cam.z; } drag.x = e.clientX; drag.y = e.clientY;
  });
  const lift = e => {
    touches.delete(e.pointerId); pinch = 0; const d = drag, x = e.clientX, y = e.clientY; drag = null; if (!d || !playing || e.type === 'pointercancel') return;
    if (d.kind === 'paint' && tool === 'pole' && d.ok && Math.hypot(d.ok[0] - d.x, d.ok[1] - d.y) >= 2) useTool(...d.ok, true); // the line ends where you let go
    if (d.kind === 'box' && d.far) { const [x0, x1] = [d.x0, x].sort((a, b) => a - b), [y0, y1] = [d.y0, y].sort((a, b) => a - b); if (!d.add) picked.clear(); for (const u of S.u) { const [a, b] = toScreen(u.x, u.y, 8); if (a > x0 && a < x1 && b > y0 && b < y1) picked.add(u.id); } sel = null; panels(); return; }
    if (d.kind !== 'box' && d.kind !== 'tap' || d.far) return; if (tool) { useTool(...anchor(tool, ...toWorld(x, y))); return; }
    const u = unitAt(S.u, x, y, 18);
    if (u && !(d.kind === 'tap' && picked.has(u.id))) { if (!d.add) picked.clear(); picked.add(u.id); sel = null; } // click a drone: select it
    else if (picked.size) command(x, y); // with drones selected, every click is an order
    else sel = buildingAt(x, y);
    panels();
  };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift); cv.addEventListener('pointerleave', () => { if (!drag) hover = null; });
  addEventListener('contextmenu', e => { if (playing) e.preventDefault(); });
  let wheelMouse = -999, trackpad = -999;
  cv.addEventListener('wheel', e => { // mouse wheels zoom; trackpads scroll the map and pinch to zoom
    e.preventDefault(); if (!playing) return; const now = performance.now();
    if (e.deltaMode === 1 || !e.deltaX && Math.abs(e.deltaY) >= 50 && Math.abs(e.wheelDeltaY || 0) % 120 === 0 && now - trackpad > 400) wheelMouse = now; else trackpad = now;
    if (e.ctrlKey) zoomAt(Math.exp(-e.deltaY * .01), e.clientX, e.clientY); else if (wheelMouse === now) zoomAt(e.deltaY < 0 ? 1.13 : 1 / 1.13, e.clientX, e.clientY); else { cam.x += e.deltaX / cam.z; cam.y += e.deltaY / cam.z; }
  }, { passive: false });
  addEventListener('keydown', e => {
    if (!playing || !$('veil').hidden) { if ((e.key === 'Escape' || e.key.toLowerCase() === 't' && $('tech')) && playing && !S.over) resume(); return; } if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase();
    if (k === ' ' && e.target.tagName === 'BUTTON') return; if (k.startsWith('arrow') || k === ' ') e.preventDefault(); if (e.repeat && k !== '[' && k !== ']') return; held.add(k); audio();
    const t = BUILD[KEYS.indexOf(k)]; if (t && k.length === 1) return pickTool(tool === t ? null : t);
    if (k === 'x') pickTool(tool === 'x' ? null : 'x'); else if (k === 'f') setSpeed(speed === 1 ? 2 : speed === 2 ? 4 : 1); else if (k === ']') zoomAt(1.15); else if (k === '[') zoomAt(1 / 1.15); else if (k === 'h') look(Sim.C + 1, Sim.C + 1); else if (k === 't') trade(); else if (k === 'e') muster(); else if (k === 'q') turn(-1); else if (k === 'r') turn(1); else if (k === 'v') seeThrough();
    else if (k === 'u' && sel) { const why = Sim.upgrade(S, sel); if (why) refuse(why); dirty = true; panels(); } else if (k === 'escape') { if (tool || sel || picked.size) { tool = sel = null; picked.clear(); panels(); } else menu(); }
  });
  addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (k === ' ' && held.has(' ') && playing && $('veil').hidden && drag?.kind !== 'pan') setSpeed(speed ? 0 : lastSpeed); held.delete(k); }); addEventListener('blur', () => held.clear());
  for (const k of [0, 1, 2, 4]) $('s' + k).onclick = () => { setSpeed(k); cv.focus({ preventScroll: true }); };
  $('menu').onclick = menu; $('trade').onclick = () => { audio(); trade(); }; $('early').onclick = () => { audio(); Sim.callEarly(S); if (!speed) setSpeed(lastSpeed); cv.focus({ preventScroll: true }); }; $('turnL').onclick = () => turn(-1); $('turnR').onclick = () => turn(1); $('ghost').onclick = seeThrough; $('all').onclick = () => { audio(); muster(); };
  const mc = $('mini').querySelector('canvas'), mg = mc.getContext('2d'), MX = 4.3, MY = 2.15, mini = (x, y) => [176 + (x - y) * MX, 6 + (x + y) * MY]; let mdown = false;
  const mlook = e => { const r = mc.getBoundingClientRect(); cam.x = ((e.clientX - r.left) / r.width * 352 - 176) / MX * TW; cam.y = ((e.clientY - r.top) / r.height * 184 - 6) / MY * TH; };
  mc.onpointerdown = e => { mdown = true; mc.setPointerCapture(e.pointerId); mlook(e); }; mc.onpointermove = e => mdown && mlook(e); mc.onpointerup = mc.onpointercancel = () => mdown = false;

  // ---- Events from the simulation become sound, sparks and words -------------
  const puff = (x, y, n, col, o = {}) => { if (parts.length < 500) for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = (o.v || 24) * (.4 + Math.random()); parts.push({ x, y, z: o.z ?? 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .5, vz: (o.up ?? 30) * Math.random(), g: o.g ?? 90, r: (o.r || 2.4) * (.6 + Math.random() * .8), life: o.life || .6, age: 0, col: Array.isArray(col) ? col[i % col.length] : col }); } };
  const ON = {
    built(e) { dirty = true; sfx('built'); puff(e.x, e.y, 10, '#d9d3b8', { z: 2, up: 14, r: 3.4 }); }, razed(e) { puff(e.x, e.y, 14, '#c9c6b4', { r: 4 }); }, shot() { sfx('shot'); },
    clash(e) { sfx('clash'); puff(e.x, e.y, 3, '#ffe9a0', { life: .25, r: 1.4, z: 12 }); }, thud(e) { sfx('thud'); puff(e.x, e.y, 3, '#c9c6b4', { z: 14 }); if (e.what === 'home') say('Zombies are at your home', 'bad'); },
    slain(e) { sfx('slain'); puff(e.x, e.y, 8, ['#8a3a35', '#7f8f6c', '#53687a']); parts.push({ x: e.x, y: e.y, z: 24, vx: 0, vy: 0, vz: 22, g: 0, life: 1, age: 0, text: '+' + e.scrap, col: '#e6eeec' }); }, fell(e) { sfx('ruined'); puff(e.x, e.y, 14, ['#ffb14a', '#f47b20', '#36434a'], { v: 40 }); say('You lost a rover', 'bad'); },
    ruined(e) { dirty = true; sfx('ruined'); puff(e.x, e.y, 36, ['#c9c6b4', '#ffb14a', '#f47b20', '#36434a'], { v: 60, up: 80, r: 4, life: 1 }); if (!calm) shake = e.what === 'home' ? 14 : 5; say(`${B[e.what].name} destroyed`, 'bad'); }, short() { sfx('short'); say('Not enough electricity. Some machines have stopped', 'bad'); },
    harvest(e) { sfx('harvest'); puff(e.x, e.y, 10, ['#f3cc4c', '#c99a2e'], { up: 34 }); parts.push({ x: e.x, y: e.y, z: 26, vx: 0, vy: 0, vz: 20, g: 0, life: 1.3, age: 0, text: `+${e.food} food`, col: '#ffe07a' }); },
    beam(e) { sfx('beam'); parts.push({ x: e.x, y: e.y, z: 22 + e.lv * 3, vx: 0, vy: 0, vz: 0, g: 0, life: .14, age: 0, beam: [e.tx, e.ty], col: '#ff4fa0' }); puff(e.tx, e.ty, 2, '#ffb3d9', { life: .25, r: 1.6, z: 12 }); }, sold(e) { sfx('sold'); say(`Sold ${e.gold} food for ${e.gold} gold`); }, tech(e) { sfx('tech'); say(`${Sim.TECH[e.id].name} installed`); dirty = true; }, hungry() { sfx('short'); say('Your family is out of food. Plant a crop field', 'bad'); },
    trained() { sfx('trained'); S.goals.trained = 1; }, night(e) { sfx('night'); say(`Night ${e.day}`, 'big'); dirty = true; }, dawn(e) { sfx('dawn'); say(`Night ${e.day} survived`, 'big'); say(`You salvage ${e.gift} wood and ${e.gift} metal`); dirty = true; keepSave(); if (e.day + 1 === Sim.WADERS) say('Something huge is coming through the water tonight', 'bad'); }, bonus(e) { sfx('bonus'); if (e.metal) say(`+${e.metal} metal`); }, lost() { sfx('lost'); const s = S; setTimeout(() => S === s && ending(), 1600); },
  };
  function events() { const list = S.x.events.splice(0); for (const e of list) ON[e.type]?.(e); }

  // The family potters about the yard by day and goes indoors at night. Just for show.
  function yard(dt) {
    const day = S.phase === 'day' && S.timer > 6, door = [Sim.C + 1.2, Sim.C + 2.2];
    for (const f of family) {
      f.mv = 0; if (!f.out && !day) continue; if (day && (f.wait -= dt) > 0) continue; f.out = true;
      if (!f.to) f.to = [door[0] + (Math.random() - .5) * 5, door[1] + (Math.random() - .3) * 3]; const to = day ? f.to : door, d = Math.hypot(to[0] - f.x, to[1] - f.y), s = dt * (day ? .6 : 1.8);
      if (d < .1) { if (day) { f.to = null; f.wait = 1 + Math.random() * 5; } else { f.out = false; f.wait = Math.random() * 8; } continue; }
      const nx = f.x + (to[0] - f.x) / d * s, ny = f.y + (to[1] - f.y) / d * s, wall = (x, y) => Sim.shut(S, x, y) && !Sim.shut(S, f.x, f.y); if (wall(nx, ny)) { f.to = null; if (!day) f.out = false; continue; } f.x = nx; f.y = ny; f.mv = 1; Sim.face(f, ...to);
    }
  }

  // ---- Drawing ----------------------------------------------------------------
  function rebuild() {
    dirty = false; objs = []; const kind = { [Sim.TREE]: ['tree', 4], [Sim.ROCK]: ['rock', 3], [Sim.ORE]: ['ore', 3] };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = kind[S.tiles[I(x, y)]], h = (x * 7 + y * 13 + x * y) % 11, c = corner(x, y); if (k) objs.push({ d: c[0] + c[1] + 1, x, y, s: Art.sprite(k[0], h % k[1]), j: k[0] === 'tree' ? (h - 5) * .9 : 0, tall: k[0] === 'ore' ? 26 : 50 }); }
    for (const b of S.b) objs.push({ d: depth(b), x: b.x, y: b.y, b, j: 0, tall: TALL[b.type] + 14 }); objs.sort((a, b) => a.d - b.d); routes = S.phase === 'day' ? S.fronts.map(f => Sim.route(S, f)) : []; if (S.phase === 'day' && S.wade) { routes.push(Sim.route(S, S.wade, true)); routes[routes.length - 1].wade = true; } mini0 = null;
  }
  // A gate faces across the barrier it stands in, or along its road when it stands alone
  function gateWay(x, y) { const bar = (a, b) => Sim.inside(a, b) && BARS.includes(S.x.map.get(S.x.occ[I(a, b)])?.type), way = (a, b) => Sim.inside(a, b) && S.road[I(a, b)], ax = bar(x - 1, y) + bar(x + 1, y), ay = bar(x, y - 1) + bar(x, y + 1), alongX = ax !== ay ? ay > ax : !!(way(x - 1, y) || way(x + 1, y)); return +(rot % 2 ? !alongX : alongX); }
  // Which neighbours a fence joins, as bits in the order of Art.LINKS. Diagonals only where no straight piece already closes the corner
  function fenceLinks(x, y) {
    const bar = (a, b) => Sim.inside(a, b) && BARS.includes(S.x.map.get(S.x.occ[I(a, b)])?.type), [cx, cy] = corner(x, y); let m = 0;
    for (const [dx, dy] of Art.LINKS) if (bar(x + dx, y + dy) && !(dx && dy && (bar(x + dx, y) || bar(x, y + dy)))) { const c = corner(x + dx, y + dy); m |= 1 << Art.LINKS.findIndex(l => l[0] === c[0] - cx && l[1] === c[1] - cy); } return m;
  }
  const art = b => b.type === 'fence' ? Art.sprite('fence', fenceLinks(b.x, b.y)) : b.type === 'gate' ? Art.sprite('gate', gateWay(b.x, b.y)) : Art.forBuilding(b);
  const glow = document.createElement('canvas'); glow.width = glow.height = 128; { const g = glow.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#ffdc9ab0'); r.addColorStop(.4, '#ffb45a48'); r.addColorStop(1, '#ff9a3a00'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }
  const diamond = (x, y, s, fill, stroke) => { ctx.beginPath(); for (const p of [[x, y], [x + s, y], [x + s, y + s], [x, y + s]]) ctx.lineTo(...P(...p)); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); } };
  const reach = (x, y, r, c) => { const [a, b] = P(x, y); ctx.beginPath(); ctx.ellipse(a, b, r * TW * 1.414, r * TH * 1.414, 0, 0, 7); ctx.fillStyle = c + '22'; ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.stroke(); };
  const bar = (x, y, w, f, c) => { ctx.fillStyle = '#10181ccc'; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 5); ctx.fillStyle = c; ctx.fillRect(x - w / 2, y, w * Math.max(0, f), 3); };
  const tag = (text, x, y, bg) => { ctx.font = `700 ${14 / cam.z}px Saira,sans-serif`; ctx.textAlign = 'center'; const w = ctx.measureText(text).width + 14 / cam.z, h = 22 / cam.z; ctx.fillStyle = bg; ctx.fillRect(x - w / 2, y - h * .72, w, h); ctx.fillStyle = '#fff'; ctx.fillText(text, x, y); };
  const ring2 = (x, y, r, c, w) => { const [a, b] = P(x, y); ctx.beginPath(); ctx.ellipse(a, b, r, r / 2, 0, 0, 7); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); };
  function draw(dt) {
    const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#6d9097'; ctx.fillRect(0, 0, cv.width, cv.height);
    shake = Math.max(0, shake - dt * 20); const z = cam.z * dpr, sx = shake ? (Math.random() - .5) * shake : 0; ctx.setTransform(z, 0, 0, z, (W / 2 + sx) * dpr - cam.x * z, H / 2 * dpr - cam.y * z);
    ctx.drawImage(ground.c, -ground.ox, -ground.oy, ground.w, ground.h);
    const x0 = cam.x - W / 2 / cam.z - 90, x1 = cam.x + W / 2 / cam.z + 90, y0 = cam.y - H / 2 / cam.z - 60, y1 = cam.y + H / 2 / cam.z + 120, seen = (x, y) => { const [a, b] = P(x, y); return a > x0 && a < x1 && b > y0 && b < y1; };
    const stamp = (s, x, y, j = 0, size = 1) => { const [a, b] = Art.P(...corner(x, y, size)); ctx.drawImage(s.c, a - s.ox + j, b - s.oy, s.w, s.h); };
    // Water glints
    ctx.fillStyle = '#d5ecec'; for (let i = 0; i < N * N; i += 3) if (S.tiles[i] === Sim.WATER && seen(i % N, i / N | 0)) { const w = Math.sin(clock * 1.3 + i * 1.7), [a, b] = P(i % N + .5, (i / N | 0) + .5); if (w > .1) { ctx.globalAlpha = w * .5; ctx.beginPath(); ctx.ellipse(a + Math.sin(i) * 9, b + Math.cos(i * 3) * 4, 6 * w, 1.1, 0, 0, 7); ctx.fill(); } } ctx.globalAlpha = 1;
    // Roads, joined into one ribbon.
    const isGate = k => S.x.map.get(S.x.occ[k])?.type === 'gate', way = (x, y) => Sim.inside(x, y) && (S.road[I(x, y)] || S.tiles[I(x, y)] === Sim.BRIDGE || isGate(I(x, y))), all = new Path2D(), mid = new Path2D();
    for (let i = 0; i < N * N; i++) if (S.road[i] || isGate(i)) {
      const x = i % N, y = i / N | 0; if (!seen(x, y)) continue; const c = P(x + .5, y + .5); let n = 0;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (way(x + dx, y + dy)) { const e = P(x + .5 + dx / 2, y + .5 + dy / 2); all.moveTo(...c); all.lineTo(...e); for (const [f, g] of [[.12, .5], [.74, 1]]) { mid.moveTo(c[0] + (e[0] - c[0]) * f, c[1] + (e[1] - c[1]) * f); mid.lineTo(c[0] + (e[0] - c[0]) * g, c[1] + (e[1] - c[1]) * g); } n++; } if (!n) { all.moveTo(...c); all.lineTo(c[0] + .1, c[1]); }
    }
    ctx.lineCap = ctx.lineJoin = 'round'; for (const [p, c, w] of [[all, '#e2dfc6', 24], [all, '#3c464a', 20], [mid, '#d9dcd0', 2]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(p); }
    // While you place something that makes, carries or uses power, show where power reaches
    const showGrid = tool && tool !== 'x' && (B[tool].draw || B[tool].grid) || sel && (B[sel.type].grid || B[sel.type].draw);
    if (showGrid) { ctx.beginPath(); for (let k = 0; k < N * N; k++) if (S.x.cover[k] >= 0) { const x = k % N, y = k / N | 0; if (!seen(x, y)) continue; ctx.moveTo(...P(x, y)); for (const p of [[x + 1, y], [x + 1, y + 1], [x, y + 1]]) ctx.lineTo(...P(...p)); ctx.closePath(); } ctx.fillStyle = '#ffd23f4a'; ctx.fill(); }
    // Where tonight's zombies will walk
    if (S.phase === 'day' && playing) {
      for (const r of routes) { ctx.beginPath(); for (const [x, y] of r) ctx.lineTo(...P(x + .5, y + .5)); ctx.setLineDash([7, 9]); ctx.lineDashOffset = calm ? 0 : -clock * 22; ctx.strokeStyle = '#5a141080'; ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = r.wade ? '#5fd4ff' : '#ff4b33'; ctx.lineWidth = 3; ctx.stroke(); }
      ctx.setLineDash([]); for (const [x, y] of S.fronts) ring2(x + .5, y + .5, 22 + (calm ? 0 : Math.sin(clock * 3) * 4), '#ff4b33', 4); if (S.wade) ring2(S.wade[0] + .5, S.wade[1] + .5, 26, '#5fd4ff', 4);
    }
    // Things drawn flat on the ground
    if (sel) { const s = B[sel.type].size, d = B[sel.type]; diamond(sel.x, sel.y, s, '#f3f3e444', '#f3f3e4'); if (d.range) reach(...Sim.mid(sel), sel.type === 'turret' ? Sim.turretStats(S, sel).range : d.range, '#ffd23f'); if (d.grid && !d.range) reach(...Sim.mid(sel), d.grid, '#ffd23f'); if (d.reach) diamond(sel.x - d.reach, sel.y - d.reach, d.reach * 2 + s, '#f3f3e422', '#f3f3e4'); if (sel.rally) ring2(...sel.rally, 11, '#ffd23f', 3); }
    const peek = (tool || picked.size) && hover && !drag ? (() => { const v = V(...hover), p = Art.P(...v); return [p[0], p[1], v[0] + v[1]]; })() : null; // things in front of the pointer fade while you aim
    let ghost = null; const wires = S.x.wires.map(([a, b]) => [Sim.mid(a), b, false, a]); if (tool && hover && !drag?.far) {
      const [x, y] = anchor(tool, ...hover); if (tool === 'x') { if (Sim.inside(x, y)) diamond(x, y, 1, '#c93a2577', '#ff5b3a'); }
      else if (Sim.inside(x, y)) {
        const why = Sim.canPlace(S, tool, x, y), d = B[tool], s = d.size, n = tool === 'logger' ? Sim.inReach(S, x, y, 2, Sim.TREE) : tool === 'miner' ? Sim.inReach(S, x, y, 2, Sim.ORE) : 0; if (d.range) reach(x + .5, y + .5, d.range, why ? '#ff5b3a' : '#ffd23f'); if (d.reach) diamond(x - d.reach, y - d.reach, d.reach * 2 + s, '#f3f3e422', '#f3f3e4');
        diamond(x, y, s, why ? '#c93a2577' : '#b6ff9a88', why ? '#ff5b3a' : '#f3f3e4'); if (d.grid) reach(x + .5, y + .5, d.grid, '#ffd23f');
        const dark = d.draw && !Sim.gridsAt(S, x, y, s).length ? 'No power here yet' : '', joins = tool === 'pole' ? S.b.filter(b => B[b.type].grid && Math.hypot(Sim.mid(b)[0] - x - .5, Sim.mid(b)[1] - y - .5) <= Sim.SPAN) : []; if (tool === 'pole' && !why) for (const b of joins) wires.push([[x + .5, y + .5], b, true]);
        ghost = { x, y, s, why, note: why || [n ? tool === 'logger' ? `${Math.min(n, 10)} of 10 trees` : `${Math.min(n, 8)} of 8 ore` : '', dark, tool === 'pole' && !joins.length ? `Too far to join: poles reach ${Sim.SPAN} tiles` : ''].filter(Boolean).join('. ') };
      }
    }
    // Selected drones: a ring, and a line to where they are going
    for (const u of S.u) if (picked.has(u.id)) { ring2(u.x, u.y, 14, '#b6ff9a', 2.4); if (u.path?.length) { ctx.beginPath(); ctx.moveTo(...P(u.x, u.y)); for (const p of u.path) ctx.lineTo(...P(...p)); ctx.setLineDash([5, 6]); ctx.strokeStyle = '#b6ff9a'; ctx.lineWidth = 2.4; ctx.stroke(); ctx.setLineDash([]); ring2(u.px, u.py, 6, '#b6ff9a', 2.4); } }
    rings = rings.filter(r => (r.t += dt) < .5); for (const r of rings) ring2(r.x, r.y, 20 * (1 - r.t * 1.6), r.c, 3);
    // Everything that stands up, back to front
    const live = [...S.u, ...S.e, ...family.filter(f => f.out)].filter(u => seen(u.x, u.y)); for (const u of live) { const v = V(u.x, u.y); u.vd = v[0] + v[1]; u.face = facing(u); u.wet = u.type === 'wader' && S.tiles[I(Math.min(N - 1, u.x | 0), Math.min(N - 1, u.y | 0))] === Sim.WATER; } live.sort((a, b) => a.vd - b.vd); let j = 0;
    const one = (u, a = 1) => { const p = P(u.x, u.y); ctx.globalAlpha = a * (u.max ? Math.min(1, (S.t - u.born) * 2 + .1) : 1); Art.person(ctx, u, p[0], p[1], clock, u.type === 'rover' ? toward(u.x, u.y, u.aim) : null); };
    const covers = o => { const s = o.b ? B[o.b.type].size : 1, [a, b] = Art.P(...corner(o.x, o.y, s)); return Math.abs(peek[0] - a) < s * TW && peek[1] < b + s * TH && peek[1] > b - o.tall; };
    const head = (b, fade) => { const [mx, my] = Sim.mid(b), [x, y] = P(mx, my, 14 + b.level * 3), d = toward(mx, my, b.aim) || [1, .5]; ctx.globalAlpha = fade; Art.gun(ctx, x, y, ...d, b.level, S.t - (b.shot ?? -9) < .08 ? 1 : 0, b.on, !!S.tech.laser); };
    const reap = b => { const t = ((b.ripe || 0) - .8) / .2, row = Math.min(3, t * 4 | 0), q = t * 4 - row, a = row % 2 ? 1.8 - q * 1.6 : .2 + q * 1.6, [x, y] = P(b.x + a, b.y + .35 + row * .45), [x2] = P(b.x + a + (row % 2 ? -1 : 1), b.y); ctx.globalAlpha = 1; Art.harvester(ctx, x, y, x2 > P(b.x + a, b.y)[0] ? 1 : -1, clock); }; // it drives up and down the ripe rows
    let list = objs; if (ghost && tool !== 'road') { const c = corner(ghost.x, ghost.y, ghost.s), o = { d: c[0] + c[1] + ghost.s, ghost: 1, x: ghost.x, y: ghost.y }, k = objs.findIndex(q => q.d > o.d), i = k < 0 ? objs.length : k; list = [...objs.slice(0, i), o, ...objs.slice(i)]; }
    for (const o of list) {
      const mid = o.d - (o.b && B[o.b.type].size === 2 ? 1 : .5); while (j < live.length && live[j].vd < mid + .5) one(live[j++]); if (!seen(o.x, o.y)) continue;
      if (o.ghost) { ctx.globalAlpha = .65; stamp(Art.sprite(tool === 'turret' ? 'turretIcon' : tool, tool === 'gate' ? gateWay(o.x, o.y) : tool === 'fence' ? fenceLinks(o.x, o.y) : B[tool].grow ? 3 : 0), o.x, o.y, 0, B[tool].size); continue; }
      const b = o.b, fade = ghostly && b?.type !== 'home' ? .28 : peek && o.d > peek[2] + .6 && covers(o) ? .35 : 1; if (ghostly && b) diamond(o.x, o.y, B[b.type].size, null, '#f3f3e499'); ctx.globalAlpha = fade;
      if (b) { stamp(art(b), b.x, b.y, S.t - (b.hit ?? -9) < .1 ? 1.5 : 0, B[b.type].size); if (b.type === 'turret') head(b, fade); if (b.type === 'field' && b.ripe > .8 && b.rate) reap(b); } else stamp(o.s, o.x, o.y, o.j);
    }
    while (j < live.length) one(live[j++]); for (const u of live) one(u, .4); ctx.globalAlpha = 1; // a faint second pass shows people, drones and zombies through whatever hides them
    // Wires, slung between pole tops
    const TOP = { pole: 55, generator: 27, home: 50 }; ctx.lineCap = 'round'; for (const [p, b, plan, from] of wires) {
      [ax, ay] = P(...p, TOP[from ? from.type : 'pole']), [bx, by] = P(...Sim.mid(b), TOP[b.type]), sag = 6 + Math.hypot(ax - bx, ay - by) * .06;
      for (const o of plan ? [0] : [-4, 4]) { ctx.beginPath(); ctx.moveTo(ax + o, ay); ctx.quadraticCurveTo((ax + bx) / 2 + o, (ay + by) / 2 + sag, bx + o, by); ctx.strokeStyle = plan ? '#ffd23f' : '#1d282c'; ctx.lineWidth = plan ? 2.4 : 1.5; ctx.setLineDash(plan ? [5, 5] : []); ctx.stroke(); } ctx.setLineDash([]);
    }
    // Generator smoke
    if (!calm && speed && Math.random() < dt * 7) { const h = S.b.filter(b => b.type === 'generator' && b.on), b = h[Math.random() * h.length | 0]; if (b) { const [x, y] = corner(b.x, b.y), [wx, wy] = unV(x + .3, y + .4); parts.push({ x: wx, y: wy, z: 44, vx: 5, vy: 0, vz: 13, g: 0, r: 3.2, life: 2, age: 0, col: '#d5d8d2', soft: 1 }); } }
    // Night falls over the land, then the lamps come on
    const target = S.phase === 'night' ? 1 : S.timer < 8 && playing ? .45 * (1 - S.timer / 8) : 0; dusk += (target - dusk) * Math.min(1, dt * 1.6);
    if (dusk > .01) {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = dusk; ctx.fillStyle = '#6a7cae'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore();
      for (const e of S.e) if (seen(e.x, e.y)) one(e, .55 * dusk); // zombies keep some of their colour, so they stand out in the dark
      ctx.globalAlpha = 1; ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const lamp = (x, y, z, r, k = 1) => { if (!seen(x, y)) return; const [a, b] = P(x, y, z); ctx.globalAlpha = dusk * k; ctx.drawImage(glow, a - r, b - r * .8, r * 2, r * 1.6); };
      for (const b of S.b) if (!BARS.includes(b.type) && b.type !== 'pole' && b.type !== 'field' && (b.on || b.type === 'home')) lamp(...Sim.mid(b), 6, b.type === 'home' ? 130 : 48, .7); for (const u of S.u) lamp(u.x, u.y, 6, 30, .6);
      ctx.globalAlpha = dusk; ctx.fillStyle = '#ff4030'; for (const e of S.e) if (seen(e.x, e.y)) { const k = Art.BULK[e.type] || 1, [a, b] = P(e.x, e.y, e.wet ? -6 * k : 0); ctx.beginPath(); ctx.arc(a + (e.face || 1) * (e.type === 'runner' ? 9 : 7) * k, b - 17.4 * k, 1.3 * k, 0, 7); ctx.fill(); } ctx.restore();
    }
    ctx.globalAlpha = 1; for (const p of S.shots) { const q = Math.hypot(p.tx - p.x, p.ty - p.y), f = Math.min(1, q / p.d0), [a, b] = P(p.x, p.y, p.z * f + 9 * (1 - f)), [c, d] = P(p.tx, p.ty, 9), l = Math.hypot(c - a, d - b) || 1; ctx.strokeStyle = '#fff0b0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(a - (c - a) / l * 12, b - (d - b) / l * 12); ctx.stroke(); }
    for (const p of parts) {
      p.age += dt; p.z += p.vz * dt; p.vz -= p.g * dt; if (p.z < 0) { p.z = 0; p.vz = 0; } p.px = (p.px || 0) + p.vx * dt; p.py = (p.py || 0) + p.vy * dt; const [a, b] = P(p.x, p.y, p.z), f = 1 - p.age / p.life; if (f <= 0) continue; ctx.globalAlpha = p.soft ? f * .4 : Math.min(1, f * 1.6); ctx.fillStyle = p.col;
      if (p.beam) { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(...P(...p.beam, 12)); ctx.strokeStyle = p.col + '70'; ctx.lineWidth = 7 * f; ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); continue; }
      if (p.text) { ctx.font = '700 12px Saira,sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#1d282c'; ctx.strokeText(p.text, a, b); ctx.fillText(p.text, a, b); } else { ctx.beginPath(); ctx.arc(a + p.px, b + p.py, p.soft ? p.r * (2 - f) : p.r * (.4 + f * .6), 0, 7); ctx.fill(); }
    }
    parts = parts.filter(p => p.age < p.life); ctx.globalAlpha = 1;
    // Health and warnings stay readable at night
    for (const e of S.e) if (e.hp < e.max) bar(...P(e.x, e.y, (e.wet ? 20 : 26) * (Art.BULK[e.type] || 1)), 18 * (Art.BULK[e.type] ? 1.6 : 1), e.hp / e.max, '#ff5b3a'); for (const u of S.u) if (u.hp < Sim.roverHp(S) || picked.has(u.id)) bar(...P(u.x, u.y, 27), 20, u.hp / Sim.roverHp(S), '#a9dd7c');
    for (const b of S.b) {
      const m = Sim.maxHp(b), [a, c] = P(...Sim.mid(b), TALL[b.type] + 14); if (b.hp < m - 1) bar(a, c, b.type === 'home' ? 64 : 28, b.hp / m, b.hp / m > .4 ? '#ffd23f' : '#ff5b3a');
      if (playing && !BARS.includes(b.type) && b.type !== 'home' && !b.on) { const y = c - 12 + (calm ? 0 : Math.sin(clock * 3) * 2); ctx.fillStyle = '#1d282c'; ctx.beginPath(); ctx.arc(a, y, 10, 0, 7); ctx.fill(); ctx.strokeStyle = '#ff5b3a'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#ffd23f'; ctx.beginPath(); for (const [p, q] of [[1.5, -7], [-4, 1], [0, 1], [-1.5, 7], [4, -1], [0, -1]]) ctx.lineTo(a + p, y + q); ctx.fill(); ctx.beginPath(); ctx.moveTo(a - 7, y - 7); ctx.lineTo(a + 7, y + 7); ctx.stroke(); }
    }
    if (ghost?.note) tag(ghost.note, ...P(ghost.x + ghost.s / 2, ghost.y + ghost.s / 2, 62), ghost.why ? '#c93a25' : '#1d282c');
    if (playing) { let c = tool || picked.size ? 'crosshair' : ''; if (!tool && !picked.size && hover && !drag) { const p = toScreen(...hover); if (unitAt(S.u, ...p, 18) || buildingAt(...p, true)) c = 'pointer'; } cv.style.cursor = c; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); if (drag?.kind === 'box' && drag.far) { const r = [drag.x0, drag.y0, drag.x - drag.x0, drag.y - drag.y0]; ctx.strokeStyle = '#b6ff9a'; ctx.fillStyle = '#b6ff9a22'; ctx.lineWidth = 2; ctx.fillRect(...r); ctx.strokeRect(...r); }
  }
  let mini0 = null;
  function drawMini() {
    if (!mini0) { mini0 = document.createElement('canvas'); mini0.width = 352; mini0.height = 184; const g = mini0.getContext('2d'); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = I(x, y), c = corner(x, y); g.fillStyle = S.road[k] ? '#2c363a' : ['#a3ad66', '#3a7787', '#75777a', '#48765a', '#c9cec6', '#e08a3c'][S.tiles[k]]; g.beginPath(); for (const [a, b] of [[-.05, -.05], [1.05, -.05], [1.05, 1.05], [-.05, 1.05]]) g.lineTo(...mini(c[0] + a, c[1] + b)); g.fill(); } }
    mg.clearRect(0, 0, 352, 184); mg.drawImage(mini0, 0, 0); const dot = (wx, wy, r, c) => { const [x, y] = mini(...V(wx, wy)); mg.fillStyle = c; mg.fillRect(x - r / 2, y - r / 2, r, r); };
    for (const b of S.b) dot(...Sim.mid(b), b.type === 'home' ? 14 : B[b.type].size > 1 ? 10 : 6, b.type === 'home' ? '#fff' : BARS.includes(b.type) ? '#d5d8cc' : '#f47b20'); if (S.phase === 'day') for (const [x, y] of S.fronts) dot(x + .5, y + .5, 11, '#ff4b33'); for (const u of S.u) dot(u.x, u.y, 6, '#b6ff9a'); for (const e of S.e) dot(e.x, e.y, 6, '#ff2a1a');
    const w = innerWidth / cam.z / TW * MX, h = innerHeight / cam.z / TH * MY; mg.strokeStyle = '#f3f3e4'; mg.lineWidth = 2; mg.strokeRect(176 + cam.x / TW * MX - w / 2, 6 + cam.y / TH * MY - h / 2, w, h);
  }

  // ---- Main loop ---------------------------------------------------------------
  let slow = 0;
  function tick(dt) {
    if (!S) return; clock += dt * (calm ? .4 : 1);
    if (playing && $('veil').hidden) {
      const v = 620 * dt / cam.z, h = (...k) => k.some(q => held.has(q)); if (h('a', 'arrowleft')) cam.x -= v; if (h('d', 'arrowright')) cam.x += v; if (h('w', 'arrowup')) cam.y -= v; if (h('s', 'arrowdown')) cam.y += v;
      acc += dt * speed; let n = 0; while (acc >= Sim.DT && n++ < 12) { Sim.step(S); acc -= Sim.DT; if (S.over) break; } if (acc > .5) acc = 0;
      if ((S.phase === 'night') !== wasNight) { wasNight = !wasNight; dirty = true; } events(); if (speed) yard(dt * speed); if ((slow += dt) > .15) { slow = 0; panels(); drawMini(); }
    } else if (!playing) yard(dt);
    clampCam(); if (dirty) rebuild(); draw(dt);
  }
  function frame(now) { const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; tick(dt); requestAnimationFrame(frame); }
  // The title screen looks out over a working homestead at dusk
  function showOff() {
    const T = Sim.create(20), { C } = Sim; T.wood = T.metal = 1e5; for (const [t, n, r] of [['generator', 3, 4], ['logger', 2, 6], ['miner', 2, 6], ['bay', 1, 4], ['field', 1, 5], ['greenhouse', 1, 6], ['turret', 6, 5]]) for (let i = 0; i < n; i++) { let best = null; for (let y = 4; y < N - 4; y++) for (let x = 4; x < N - 4; x++) if (!Sim.canPlace(T, t, x, y) && Sim.gridsAt(T, x, y, 1).length) { const d = Math.abs(Math.hypot(x - C, y - C) - r) + (x * 7 + y * 3) % 5 * .3; if (!best || d < best[0]) best = [d, x, y]; } if (best) Sim.place(T, t, best[1], best[2]); }
    T.b.forEach((b, i) => { b.on = true; b.ripe = .8; if (b.type === 'turret') { b.level = 1 + i % 4; b.aim = [[1, .2], [-.6, 1], [.4, 1]][i % 3]; } b.hp = Sim.maxHp(b); }); T.x.events = []; open(T); T.timer = 20; dusk = 0; cam.z = Math.max(.9, Math.min(1.9, innerWidth / 850)); cam.x -= innerWidth * .2 / cam.z * (innerWidth > 760); cam.y += innerHeight * .02;
  }
  window.zombieDefense = { get S() { return S; }, tick, begin, panels, toScreen, cam, turn, setSpeed, get picked() { return picked.size; } }; // for tests
  showOff(); title(); requestAnimationFrame(frame);
}
