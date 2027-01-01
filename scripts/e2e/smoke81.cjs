/**
 * What the landmarks look like while somebody shoots at them, and after that. The rules know a
 * number of hit points and the tick it fell; until January 2027 one saw the same model down to
 * the last point, and then another one.
 *
 * The dam: stones that are knocked out where it was hit, water out of every hole, a lake that
 * runs out through the gap. Its wall stood across the railway.
 *
 * The tower: plates that go on the side it is hit from, a lean towards the side it will fall to, a
 * shaft that breaks on its way down and lies where the rules' blasts were, off the tracks.
 *
 * The refinery: holes that burn, a flare that grows and a pump that slows down as its health goes,
 * three blasts that each take their own part of it, and fire on the ground where the rules burn
 * people and nowhere else. The ship: she lists towards whoever shoots at her, breaks in two, and
 * the wave one sees is where the rules have theirs. The sluice: a gate that sags, slams shut, backs
 * the lava up and bursts, and a river that is cold to look at when the rules let one walk on it.
 * The depot and the rocket: holes that burn, drums that lie burning where the rules will have them
 * go off, one at a time, and a rocket that leaves its tower behind. The smoke: as wide as the circle no gun sees through.
 *
 * Every part is a battlefield of its own, because each map has one landmark. Names on the
 * command line run only those.
 */
const field = require('./field.cjs');

const HELP = `
  const L = () => __ewDebug.landmark().now, HOME = 0, AIR = 1, LIES = 3, GONE = 4, works = n => __ewScene.getObjectByName(n).userData.bits;
  const programs = () => new Set(__ewGL.info.programs.map(p => p.cacheKey)), late = old => __ewGL.info.programs.filter(p => !old.has(p.cacheKey)).map(p => p.name + ' ' + p.cacheKey.slice(-60).replace(/[^a-z0-9]+/gi, ' ')).join(' | '), pics = async n => { for (let i = 0; i < n; i++) await t.frame(); };
  const raze = async left => { __ewDebug.razeLandmark('WEST', left); await pics(3); };
  // One missile, and the battle stops at the tick it goes
  const fell = async () => { const l = L(); __ewDebug.razeLandmark('WEST'); for (let i = 0; i < 9 && !L().fell; i++) { __ewDebug.spawn('WEST', 'MISSILE_STRIKE', l.x, Math.max(101, l.y)); for (let n = 0; n < 200 && !L().fell; n++) __ewDebug.fastForward(1); } await t.frame(); return L().fell; };
`;
const page = f => { const s = String(f), at = s.indexOf('{') + 1; return s.slice(0, at) + HELP + s.slice(at); };
const say = f => JSON.stringify(f, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v);
const only = process.argv.slice(2).filter(a => !a.startsWith('--')), part = async (name, map, look, judge, more = {}) => { if (!only.length || only.includes(name)) await field({ [name]: page(more.swap ? String(look).replace(...more.swap) : look) }, { [name]: judge }, { map, ...more }); };

(async () => {
  await part('dam', 'COUNTRYSIDE', async t => {
    const out = {}; await t.wait(1200); for (const k of ['WEST', 'EAST']) __ewDebug.stance(k, 'hold'); const l = L(); if (l?.kind !== 'dam') return { kind: l?.kind };
    const R = () => __ewScene.getObjectByName('reservoir').userData, bits = () => works('dam'), shell = () => bits().filter(o => o.p.skin && o.p.tag === 'mid'), out_ = () => shell().filter(o => o.mode !== HOME), old = programs();
    const jets = () => { const g = __ewScene.getObjectByName('jets').geometry, a = g.getAttribute('aHow'), f = g.getAttribute('aFrom'), on = []; for (let i = 0; i < a.count; i++) if (a.getY(i) > 0.3) on.push({ x: f.getX(i), y: f.getY(i), hard: a.getX(i) }); return on; };
    await pics(3); out.whole = { out: out_().length, of: shell().length, jets: jets().length, level: R().level.value };
    // Hit on its east end: that is where the stones go
    __ewDebug.plant('barrel', l.x + 26, l.y + 6); __ewDebug.ignite(l.x + 26, l.y + 6); await t.until(() => R().mem.blasts.age < 1, 9000); await raze(0.85); // a small bang, and what it would have done with others before it
    const hit = out_(); out.hit = { hp: L().hp / 1800, n: hit.length, x: hit.reduce((s, o) => s + o.p.at[0], 0) / hit.length };
    await raze(0.4); out.worn = { n: out_().length }; await t.until(() => jets().length >= 12, 9000); const js = jets(); out.worn.jets = js.length; out.worn.low = Math.max(...js.filter(j => j.y < 12).map(j => j.hard)); out.worn.high = Math.min(...js.filter(j => j.y > 20).map(j => j.hard));
    // And then it gives
    out.tick = await fell(); __ewDebug.fastForward(12); await t.frame(); out.before = { burst: R().mem.burst }; __ewDebug.fastForward(40); await t.until(() => R().mem.burst, 9000); await pics(3);
    const goes = () => bits().filter(o => Math.abs(o.p.at[0]) < 17 && ['mid', 'top', 'core'].includes(o.p.tag)); out.burst = { stand: goes().filter(o => o.mode === HOME).length, chute: R().chute.value, jets: jets().length, ends: bits().filter(o => !o.p.tag && o.mode !== HOME).length };
    const levels = [R().level.value]; for (let i = 0; i < 8; i++) { __ewDebug.fastForward(70); await pics(2); levels.push(R().level.value); } out.levels = levels; await t.until(() => !bits().some(o => o.mode === AIR || o.mode === LIES && o.age < 4 && o.p.at[2] > 4 && o.pos.z > 4), 40000); await pics(3);
    const lie = bits().filter(o => o.mode === LIES && o.size > 0.5), b = R().basin; out.lie = { n: lie.length, behind: lie.filter(o => o.pos.z < 4).length, tracks: lie.filter(o => Math.abs(o.pos.x - b.track(o.pos.z)) < 12).length, far: Math.max(...lie.map(o => o.pos.z)), gone: bits().filter(o => o.mode === GONE).length, chute: R().chute.value };
    out.compiled = late(old); return out;
  }, (out, check) => {
    check(out.whole && !out.whole.out && out.whole.jets === 3 && out.whole.level > 36, 'as it stands: ' + say(out.whole ?? out)); if (!out.whole) return;
    check(out.hit.n > 1 && out.hit.x > 8, 'hit on its east end: ' + say(out.hit)); check(out.worn.n >= out.hit.n + 5 && out.worn.jets >= 12 && out.worn.low > out.worn.high + 2, 'with 40% left: ' + say(out.worn));
    check(!out.before.burst, 'it went before the rules let the water go'); check(!out.burst.stand && out.burst.chute > 0.5 && !out.burst.jets && !out.burst.ends, 'the wall gives: ' + say(out.burst));
    check(out.levels.every((v, i) => !i || v <= out.levels[i - 1]) && out.levels[0] > 30 && out.levels.at(-1) < 5, 'the lake: ' + say(out.levels)); check(out.lie.n > 15 && !out.lie.behind && !out.lie.tracks && out.lie.far > 60 && !out.lie.chute, 'what is left of it: ' + say(out.lie));
    check(!out.compiled, `${out.compiled} shaders compiled in the middle of a battle`);
  });

  for (const by of ['WEST', 'EAST']) await part('tower', 'URBAN', async t => {
    const out = {}, by = '@BY'; await t.wait(1200); for (const k of ['WEST', 'EAST']) __ewDebug.stance(k, 'hold'); const l = L(), bits = () => works('tower'), skin = () => bits().filter(o => o.p.skin), out_ = () => skin().filter(o => o.mode !== HOME), old = programs();
    const top = () => bits().find(o => o.p.tag === 'lamp').pos; await pics(3); out.whole = { out: out_().length, of: skin().length, lean: top().x - 5 };
    __ewDebug.razeLandmark(by, 0.9); await pics(2); __ewDebug.plant('barrel', l.x + 30, l.y); __ewDebug.ignite(l.x + 30, l.y); await t.until(() => __ewDebug.fxStats.fireballs > 0 && L().hp < 1620, 9000); await pics(2); const first = out_().length; __ewDebug.razeLandmark(by, 0.3); await pics(2); const hit = out_(); out.hit = { first, n: hit.length };
    await t.wait(2500); await t.until(() => Math.abs(top().x - 5) > 4, 9000); out.worn = { lean: top().x - 5 };
    __ewDebug.razeLandmark(by); __ewDebug.spawn(by, 'MISSILE_STRIKE', l.x, Math.max(101, l.y)); for (let n = 0; n < 600 && !L().fell; n++) __ewDebug.fastForward(1); const dir = out.dir = L().dir, seen = []; await t.frame(); const shot = new Set(out_()); // what came off while it still stood may lie on any side
    for (let i = 0; i < 9; i++) { __ewDebug.fastForward(9); await t.frame(); const p = bits().filter(o => o.mode === HOME && o.p.tag === 'cabin'), q = bits().filter(o => o.mode === HOME && o.p.tag === 'shaft' && o.p.at[1] < 50); if (p.length && q.length) { const mean = a => a.reduce((s, o) => { const r = o.q.clone().multiply(o.home.clone().invert()); return s - dir * 2 * Math.atan2(r.z, r.w); }, 0) / a.length; /* how far they have turned */ seen.push([mean(p), mean(q), Math.max(...p.map(o => o.pos.y))]); } } out.seen = seen;
    __ewDebug.fastForward(40); await t.until(() => bits().every(o => o.mode !== AIR && !(o.p.tag && o.mode === HOME && o.p.tag !== 'stump')), 40000); await t.wait(4000); await pics(4);
    const rail = __ewScene.getObjectByName('tower').userData.line, lie = bits().filter(o => o.mode === LIES && ['shaft', 'cabin'].includes(o.p.tag) && !shot.has(o)); out.lie = { n: lie.length, wrong: lie.filter(o => o.pos.x * dir < -30).length, far: Math.max(...lie.map(o => o.pos.x * dir)), high: Math.max(...lie.map(o => o.pos.y)), tracks: lie.filter(o => Math.abs(o.pos.x - rail(o.pos.z)) < 11).length, stump: bits().filter(o => o.p.tag === 'stump' && o.mode === HOME).length };
    out.compiled = late(old); return out;
  }, (out, check) => {
    check(!out.whole.out && Math.abs(out.whole.lean) < 0.3, 'as it stands: ' + say(out.whole)); check(out.hit.n >= 15 && out.hit.n > out.hit.first, 'hit: ' + say(out.hit)); const dir = by === 'WEST' ? 1 : -1;
    check(out.dir === dir && out.worn.lean * dir > 4, `shot at by ${by} it leans by ${say(out.worn)} and falls to ${out.dir}`);
    check(out.seen.length > 5 && out.seen.some(([top, low]) => low > top + 0.05) && out.seen.at(-1)[2] < 70 && out.seen.every(([top], i, a) => top > (i ? a[i - 1][0] : 0) - 0.005), 'on its way down: ' + say(out.seen)); check(out.lie.n > 60 && !out.lie.wrong && out.lie.far > 80 && out.lie.high < 24 && !out.lie.tracks && out.lie.stump > 8, 'what lies there: ' + say(out.lie));
    check(!out.compiled, `${out.compiled} shaders compiled in the middle of a battle`);
  }, { swap: ['@BY', by] });

  await part('refinery', 'DESERT', async t => {
    const out = {}; await t.wait(1200); for (const k of ['WEST', 'EAST']) __ewDebug.stance(k, 'hold'); __ewDebug.setWeather('clear', 900); const l = L(), U = __ewScene.getObjectByName('refinery').userData, bits = () => works('refinery'), old = programs();
    const tag = n => bits().filter(o => o.p.tag === n), off = n => { const a = tag(n); return a.filter(o => o.mode !== HOME).length / a.length; }, shell = () => bits().filter(o => o.p.skin), burns = () => U.fires.leaks.filter(f => f.userData.heat > 0.5).length;
    // How fast the pump nods, by the pictures, since a slow machine draws few of them
    const pace = async () => { const a = U.mem.phase, c = U.mem.clock; await pics(6); return (U.mem.phase - a) / (U.mem.clock - c); };
    await pics(3); out.whole = { out: shell().filter(o => o.mode !== HOME).length, of: shell().length, burns: burns(), flare: U.fires.flare.userData.heat, smoke: U.mem.smoke.k, pace: await pace(), sunk: U.sunk() };
    __ewDebug.plant('barrel', l.x - 30, l.y - 6); __ewDebug.ignite(l.x - 30, l.y - 6); await t.until(() => U.mem.blasts.age < 1, 9000); await raze(0.8); const hit = shell().filter(o => o.mode !== HOME); out.hit = { n: hit.length, x: hit.reduce((s, o) => s + o.p.at[0], 0) / hit.length };
    await raze(0.35); await t.until(() => burns() >= 3 && U.fires.flare.userData.heat > 1.5, 20000); out.worn = { n: shell().filter(o => o.mode !== HOME).length, burns: burns(), flare: U.fires.flare.userData.heat, smoke: U.mem.smoke.k, pace: await pace() };
    // One blast after the other, by the clock of the rules
    await fell(); const at = async n => { const now = () => __ewDebug.fastForward(0).tick; __ewDebug.fastForward(Math.max(0, n - now() + L().fell)); const t = now() - L().fell; await pics(2); const tip = tag('flare').find(o => o.p.at[1] > 52 && o.p.at[1] < 60); return { t, east: off('tank1'), west: off('tank0'), flare: tip.mode === HOME ? tip.pos.y : 0 }; };
    out.first = await at(6); out.second = await at(58); out.third = await at(70); __ewDebug.fastForward(200); await pics(3);
    const lit = () => U.fires.oil.filter(f => f.userData.heat > 0.4).map(f => ({ x: l.x + f.position.x, y: l.y + f.position.z })); await t.until(() => lit().length >= 40, 20000); const fire = lit(), pools = L().pools; out.fire = { palls: __ewScene.getObjectByName('smoke').geometry.instanceCount / 36, pools: pools.length, least: Math.min(...pools.map(p => fire.filter(f => Math.hypot(f.x - p.x, f.y - p.y) < 23).length)), stray: fire.filter(f => pools.every(p => Math.hypot(f.x - p.x, f.y - p.y) > 23)).length };
    __ewDebug.fastForward(3000); await t.until(() => !lit().length && bits().every(o => o.mode !== AIR), 40000); const lie = bits().filter(o => o.mode === LIES), { treadAt } = __ewScene.getObjectByName('meadow').userData;
    const line = __ewScene.getObjectByName('refinery').userData.line, onLine = () => lie.filter(o => Math.abs(o.pos.x - line(o.pos.z)) < 11).length; await t.until(() => !onLine(), 10000); out.after = { tracks: onLine(), lit: lit().length, lie: lie.length, dark: bits().filter(o => o.mode !== GONE).reduce((s, o, i, a) => s + o.dark / a.length, 0), stub: 1 - off('stub0'), sunk: U.sunk(), burnt: Math.max(...pools.slice(1).map(p => treadAt(p.x, p.y).burnt)) };
    out.compiled = late(old); return out;
  }, (out, check) => {
    const { whole, worn, first, second, third } = out; check(!whole.out && !whole.burns && whole.flare > 0.5 && whole.flare < 1 && whole.smoke < 0.05 && whole.pace > 1.5 && Math.abs(whole.sunk) < 0.1, 'as it stands: ' + say(whole));
    check(out.hit.n > 2 && out.hit.x < -14, 'hit in the west: ' + say(out.hit)); check(worn.n > out.hit.n + 8 && worn.burns >= 3 && worn.flare > 1.5 && worn.smoke > 0.6 && worn.pace < whole.pace * 0.4, 'with 35% left: ' + say(worn));
    check(first.east > 0.9 && first.west < 0.75 && first.flare > 50, 'the first blast: ' + say(first)); check(second.west < 0.75 && second.flare < first.flare - 3, 'the second: ' + say(second)); check(third.west > 0.9, 'the third: ' + say(third));
    check(out.fire.palls >= 3 && out.fire.pools === 8 && out.fire.least >= 3 && !out.fire.stray, 'it burns somewhere else than in the rules: ' + say(out.fire)); check(!out.after.tracks && !out.after.lit && out.after.lie > 60 && out.after.dark > 0.6 && out.after.stub > 0.3 && Math.abs(out.after.sunk) < 0.1 && out.after.burnt > 0.4, 'what is left: ' + say(out.after));
    check(!out.compiled, `${out.compiled} shaders compiled in the middle of a battle`);
  });

  for (const by of ['WEST', 'EAST']) await part('ship', 'ARCHIPELAGO', async t => {
    const out = {}, by = '@BY'; await t.wait(1200); for (const k of ['WEST', 'EAST']) __ewDebug.stance(k, 'hold'); __ewDebug.setWeather('clear', 900); const l = L(), U = __ewScene.getObjectByName('ship').userData, bits = () => works('ship'), old = programs(), now = () => __ewDebug.fastForward(0).tick;
    const tag = n => bits().filter(o => o.p.tag === n), gone = a => a.filter(o => o.mode !== HOME).length, shell = () => bits().filter(o => o.p.skin), burns = () => U.fires.leaks.filter(f => f.userData.heat > 0.5).length, boom = () => tag('boom')[0].pos.clone(), sea = __ewScene.getObjectByName('surge').geometry, s = by === 'WEST' ? -1 : 1;
    const swings = async () => { const a = boom(); let far = 0; for (let i = 0; i < 12; i++) { await pics(1); far = Math.max(far, boom().distanceTo(a)); } return far; }, pace = async () => { const a = U.mem.swing, c = U.mem.clock; await pics(6); return (U.mem.swing - a) / (U.mem.clock - c); }, mean = n => { const a = tag(n).filter(o => o.mode === HOME), p = a[0].pos.clone().set(0, 0, 0); for (const o of a) p.addScaledVector(o.pos, 1 / a.length); return p; };
    await t.until(() => U.mem.clock > 1.2, 20000); await pics(3); out.whole = { out: gone(shell()), of: shell().length, list: U.mem.list, props: gone(tag('propW')) + gone(tag('propE')), swings: await swings(), sea: sea.drawRange.count };
    __ewDebug.razeLandmark(by, 0.92); await pics(2); __ewDebug.plant('barrel', l.x + s * 24, l.y); __ewDebug.ignite(l.x + s * 24, l.y); await t.until(() => U.mem.blasts.age < 1, 9000); __ewDebug.razeLandmark(by, 0.7); await pics(3); const hit = shell().filter(o => o.mode !== HOME); out.hit = { n: hit.length, x: hit.reduce((a, o) => a + o.p.at[0], 0) / hit.length };
    __ewDebug.razeLandmark(by, 0.25); await t.until(() => burns() >= 3 && Math.abs(U.mem.list) > 0.15, 20000); out.worn = { n: gone(shell()), list: U.mem.list, mine: gone(tag('prop' + by[0])), theirs: gone(tag('prop' + (by === 'WEST' ? 'E' : 'W'))), boxes: gone(tag('box')) / tag('box').length, burns: burns(), smoke: U.mem.smoke.k, pace: await pace() };
    const were = mean('bow').distanceTo(mean('stern'));
    // The wave, by the clock of the rules: so far from her, above the ground, and the grass lies as it went
    await fell(); const f = L().fell; out.wave = []; for (const n of [20, 60, 110, 180]) { __ewDebug.fastForward(Math.max(0, n - now() + f)); const was = now() - f; await pics(1); const P = sea.getAttribute('position'), rows = P.count / 241; let r = 0, high = 0, k = 0; for (let i = 0; i < 241; i += 8) { const a = i * rows + 2; r += Math.hypot(P.getX(a) - l.x, P.getZ(a) - l.y); high += P.getY(a); k++; } const T = now() - f, rule = T => 60 + Math.max(0, T - 14) / 190 * 340; out.wave.push({ t: was, off: Math.max(0, rule(was) - 7 - r / k, r / k - rule(T) + 7), high: high / k, seen: sea.drawRange.count > 0 }); }
    const { treadAt } = __ewScene.getObjectByName('meadow').userData; let way = 0, n = 0; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; for (let d = 90; d < 240; d += 6) { const x = l.x + Math.cos(a) * d, y = l.y + Math.sin(a) * d; if (x < 10 || x > 790 || y < 60 || y > 440) continue; const g = treadAt(x, y); if (g.flat > 0.2) { way += g.x * Math.cos(a) + g.y * Math.sin(a); n++; } } } out.grass = { n, way: way / n };
    __ewDebug.fastForward(80); await t.until(() => bits().every(o => o.mode !== AIR), 30000); await pics(4); const line = U.line, lie = bits().filter(o => o.mode === LIES), onLine = () => lie.filter(o => Math.abs(o.pos.x - line(o.pos.z)) < 11).length; await t.until(() => !onLine(), 10000); out.after = { apart: mean('bow').distanceTo(mean('stern')) - were, hold: gone(tag('hold')) / tag('hold').length, shells: gone(tag('shell')) / tag('shell').length, lie: lie.length, tracks: onLine(), dark: mean('bow') && tag('bow').filter(o => o.mode === HOME).reduce((a, o, _, all) => a + o.dark / all.length, 0), sea: sea.drawRange.count, burns: U.fires.wreck.filter(f => f.userData.heat > 0.4).length };
    out.compiled = late(old); return out;
  }, (out, check) => {
    const { whole, hit, worn, wave, after } = out, s = by === 'WEST' ? 1 : -1; check(!whole.out && Math.abs(whole.list) < 0.01 && !whole.props && whole.swings > 0.5 && whole.sea === 0, 'as she stands: ' + say(whole));
    check(hit.n > 4 && hit.x * s < -3, `hit from the ${by}: ` + say(hit)); check(worn.n > hit.n && worn.list * s > 0.15 && worn.mine >= 4 && !worn.theirs && worn.boxes >= 0.4 && worn.burns >= 3 && worn.smoke > 1 && worn.pace < 0.01, `${by} has shot her down to a quarter: ` + say(worn));
    check(wave.every(w => w.off < 2 && w.seen) && wave[0].high > wave[3].high + 4 && wave[3].high > 2, 'the wave: ' + say(wave)); check(out.grass.n > 40 && out.grass.way > 0.4, 'the grass after it: ' + say(out.grass));
    check(after.apart > 12 && after.hold === 1 && after.shells === 1 && after.lie > 40 && !after.tracks && after.dark > 0.5 && !after.sea && after.burns >= 7, 'what is left: ' + say(after)); check(!out.compiled, `${out.compiled} shaders compiled in the middle of a battle`);
  }, { swap: ['@BY', by] });

  await part('sluice', 'VOLCANO', async t => {
    const out = {}; await t.wait(1200); for (const k of ['WEST', 'EAST']) __ewDebug.stance(k, 'hold'); __ewDebug.setWeather('clear', 900); const l = L(), U = __ewScene.getObjectByName('sluice').userData, bits = () => works('sluice'), old = programs(), now = () => __ewDebug.fastForward(0).tick;
    const gate = () => bits().filter(o => o.p.tag === 'gate'), low = () => { const g = gate().filter(o => o.mode === HOME && o.p.size[1] > 20); return g.length ? g.reduce((s, o) => s + o.pos.y / g.length, 0) - 15 : null; }, pier = () => bits().filter(o => o.p.skin && o.mode !== HOME).length;
    // The river as one sees it, from above: how red it glows, here and there
    const river = __ewDebug.riverSegs, xAt = y => river.reduce((a, b) => Math.abs(a.y - y) < Math.abs(b.y - y) ? a : b).x, spots = [], bridges = __ewDebug.bridges; for (let y = 150; y < 440 && spots.length < 3; y += 10) if (bridges.every(b => Math.abs(b.y - y) > 38) && spots.every(s => y - s > 50)) spots.push(y);
    const red = async y => { await t.look(xAt(y), y, [0, 1, 0.1], 120); const p = await t.snap(xAt(y), y, 0, 20); return p.reduce((s, c) => s + c[0] / p.length, 0); }, seen = async () => { const s = __ewScene.getObjectByName('supplies'), a = []; if (s) s.visible = false; for (const y of spots) a.push(await red(y)); if (s) s.visible = true; return a; }; // the smoke of a crate is bright as well
    await t.until(() => U.mem.clock > 1.2, 20000); await pics(3); out.whole = { pier: pier(), low: low(), spots: spots.length, red: await seen() };
    await raze(0.15); await t.until(() => low() < 11, 15000); out.worn = { pier: pier(), low: low() };
    await fell(); const f = L().fell, to = async n => { __ewDebug.fastForward(Math.max(0, n - now() + f)); await pics(3); }; await to(30); out.shut = { low: low(), chain: bits().filter(o => o.p.tag === 'chain' && o.mode === HOME).length };
    await to(118); out.crust = { walk: !__ewDebug.inGulf(xAt(300), 300), cool: U.tide.cool, from: U.tide.gate, to: U.tide.fore }; await to(600); out.crust.red = await seen(); const a = { level: U.mem.level, heat: U.heat.value }; await to(2700); out.backed = { a, level: U.mem.level, heat: U.heat.value, low: low() };
    await to(3425); out.last = { walk: !__ewDebug.inGulf(xAt(300), 300), gate: gate().filter(o => o.mode !== HOME).length }; await to(3500); out.back = { walk: !__ewDebug.inGulf(xAt(300), 300), gate: gate().filter(o => o.mode === HOME).length, red: await seen() };
    await t.until(() => U.mem.level < 0.5, 9000); out.back.level = U.mem.level; out.compiled = late(old); await t.look(); return out;
  }, (out, check) => {
    const { whole, worn, shut, crust, backed, last, back } = out; check(!whole.pier && whole.low > 17 && whole.spots === 3 && whole.red.every(v => v > 120), 'as it stands: ' + say(whole)); check(worn.pier >= 10 && worn.low < 11, 'with 15% left: ' + say(worn)); check(shut.low < 2 && !shut.chain, 'half a second after it went: ' + say(shut));
    check(crust.walk && crust.cool > 0.99 && crust.from < 110 && crust.to > 450 && crust.red.every(v => v < 75), 'one can walk on it, and it looks like this: ' + say(crust)); check(backed.a.level > 5 && backed.level > backed.a.level + 5 && backed.heat > backed.a.heat + 0.3 && backed.low < 2, 'behind the gate: ' + say(backed));
    check(last.walk && !last.gate, 'just before it bursts: ' + say(last)); check(!back.walk && !back.gate && back.level < 0.5 && back.red.every(v => v > 120), 'the lava is back: ' + say(back)); check(!out.compiled, `${out.compiled} shaders compiled in the middle of a battle`);
  });

  // Seed 5 is a Countryside without a river, and so without a dam
  for (const [name, map, seed] of [['fuel', 'COUNTRYSIDE', 5], ['rocket', 'MOON', 7]]) await part(name, map, async t => {
    const out = {}; await t.wait(1200); for (const k of ['WEST', 'EAST']) __ewDebug.stance(k, 'hold'); __ewDebug.setWeather('clear', 900); const l = L(), U = __ewScene.getObjectByName('fuel').userData, bits = () => works('fuel'), old = programs(), now = () => __ewDebug.fastForward(0).tick, moon = __ewGame_MOON;
    const shell = () => bits().filter(o => o.p.skin), drums = () => bits().filter(o => o.p.tag.startsWith('drum')), lit = a => a.filter(f => f.userData.heat > 0.3).length, home = a => a.filter(o => o.mode === HOME).length, tag = re => bits().filter(o => re.test(o.p.tag));
    await pics(3); out.whole = { out: shell().length - home(shell()), of: shell().length, tipped: U.mem.tipped.filter(Boolean).length, vents: lit(U.fires.vents), leaks: lit(U.fires.leaks), lean: U.mem.lean };
    const s = moon ? 20 : -26; __ewDebug.plant('barrel', l.x + s, l.y + 4); __ewDebug.ignite(l.x + s, l.y + 4); await t.until(() => U.mem.blasts.age < 1, 9000); await raze(0.84); const hit = shell().filter(o => o.mode !== HOME); out.hit = { n: hit.length, x: hit.reduce((a, o) => a + o.p.at[0], 0) / hit.length };
    await raze(0.15); await t.until(() => lit(U.fires.leaks) >= 4 && U.mem.tipped.filter(v => v === 1).length >= 4 && (!moon || U.mem.lean > 0.055), 20000); out.worn = { n: shell().length - home(shell()), leaks: lit(U.fires.leaks), vents: lit(U.fires.vents), tipped: U.mem.tipped.filter(v => v === 1).length, arms: tag(/^arm/).length - home(tag(/^arm/)), lean: U.mem.lean, shake: U.mem.shake };
    // Nine drums, where the rules will have them go off, and each of them at its time
    await fell(); const f = L().fell, to = async n => { __ewDebug.fastForward(Math.max(0, n - now() + f)); await pics(2); }; await to(70); const pools = L().pools, off = drums().map((o, i) => Math.hypot(l.x + o.pos.x - pools[i].x, l.y + o.pos.z - pools[i].y)); out.drums = { n: home(drums()), far: Math.max(...off), lit: lit(U.fires.drums), high: Math.max(...drums().map(o => o.pos.y)) };
    out.turns = []; const left = k => pools.filter((_, i) => 92 + i * 32 > k).length; // the battle goes on while a picture is drawn: between these two
    for (let i = 0; i < 9; i++) for (const d of [-10, 2]) { await to(92 + i * 32 + d); const was = now() - f; await pics(1); const b = U.mem.blasts, n = home(drums()); out.turns.push([n, left(was), left(now() - f), d > 0 ? Math.min(...pools.map(p => Math.hypot(b.x - p.x, b.y - p.y))) : 0]); }
    if (!moon) { const { treadAt } = __ewScene.getObjectByName('meadow').userData; let way = 0, n = 0; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; for (let d = 95; d < 160; d += 6) { const x = l.x + Math.cos(a) * d, y = l.y + Math.sin(a) * d; if (x < 10 || x > 790 || y < 105 || y > 440) continue; const g = treadAt(x, y); if (g.flat > 0.2) { way += g.x * Math.cos(a) + g.y * Math.sin(a); n++; } } } out.grass = { n, way: way / n }; }
    // What took off lies somewhere else, and not on the tracks
    __ewDebug.fastForward(900); await t.until(() => bits().every(o => o.mode !== AIR), 60000); const line = U.line, lie = () => bits().filter(o => o.mode === LIES || (o.mode === HOME && Math.abs(o.pos.x) > 34)), onLine = () => lie().filter(o => Math.abs(o.pos.x - line(o.pos.z)) < 11).length; await t.until(() => !onLine(), 10000);
    const flew = bits().filter(o => o.mode === HOME && (moon ? /^(v0|lid0)/ : /^(v1|lid1)/).test(o.p.tag) && Math.abs(o.pos.x) > 34), mean = k => flew.reduce((a, o) => a + o.pos[k], 0) / flew.length; await t.until(() => !lit(U.fires.pad), 9000);
    out.after = { flew: flew.length, x: mean('x') * U.side, y: mean('y'), lie: lie().length, tracks: onLine(), pad: lit(U.fires.pad), dark: bits().filter(o => o.mode !== GONE).reduce((a, o, _, all) => a + o.dark / all.length, 0) }; out.compiled = late(old); return out;
  }, (out, check) => {
    const moon = name === 'rocket', { whole, hit, worn, drums, turns, grass, after } = out; check(!whole.out && !whole.tipped && !whole.vents && !whole.leaks && Math.abs(whole.lean) < 0.01, 'as it stands: ' + say(whole)); check(hit.n >= 4 && (moon ? hit.x > 8 : hit.x < -12), 'hit at one end: ' + say(hit));
    check(worn.n > hit.n + 15 && worn.leaks >= 4 && worn.vents >= 2 && worn.tipped >= 4 && (moon ? worn.arms >= 4 && worn.lean > 0.055 : true) && worn.shake > 0.1, 'with 15% left: ' + say(worn));
    check(drums.n === 9 && drums.far < 3 && drums.lit === 9 && drums.high < 12, 'the drums have come down: ' + say(drums)); check(turns.length === 18 && turns.every(([n, most, least, d]) => n <= most && n >= least && d < 3) && turns.filter(([, most, least]) => most === least).length > 9, 'one after the other: ' + say(turns));
    if (!moon) check(grass.n > 40 && grass.way > 0.35, 'the grass after the blast: ' + say(grass)); check(after.flew >= 12 && after.x > 38 && after.y < 14 && after.lie > 60 && !after.tracks && !after.pad && after.dark > 0.45, 'what is left: ' + say(after)); check(!out.compiled, `${out.compiled} shaders compiled in the middle of a battle`);
  }, { seed, swap: ['__ewGame_MOON', String(map === 'MOON')] });

  await part('launch', 'MOON', async t => {
    const out = {}; await t.wait(1200); for (const k of ['WEST', 'EAST']) __ewDebug.stance(k, 'hold'); const U = __ewScene.getObjectByName('fuel').userData, tag = re => works('fuel').filter(o => re.test(o.p.tag)), now = () => __ewDebug.fastForward(0).tick, old = programs(), body = () => tag(/^(v|lid|fin)0$/).filter(o => o.mode === HOME), rose = () => { const a = body(); return a.reduce((s, o) => s + o.pos.y - o.p.at[1], 0) / a.length; };
    await pics(3); const arm0 = tag(/^arm0$/)[0].pos.clone(), n = body().length; __ewDebug.launchRocket(); const from = now(), to = async k => { __ewDebug.fastForward(Math.max(0, k - now() + from)); await pics(2); }; await to(30); out.held = { rose: rose(), arm: tag(/^arm0$/)[0].pos.distanceTo(arm0) };
    out.way = []; for (const k of [100, 180, 260]) { await to(k); const at = now() - from; out.way.push([rose(), 0.0042 * (at - 40) ** 2, U.fires.jets.filter(f => f.userData.heat > 0.5).length, Math.min(...U.fires.jets.map(f => f.position.y))]); } out.still = { legs: tag(/^leg/).filter(o => o.mode === HOME && o.pos.y === o.p.at[1]).length / tag(/^leg/).length, body: body().length, n };
    await to(700); out.gone = { body: body().length, jets: U.fires.jets.filter(f => f.userData.heat > 0.1).length }; out.compiled = late(old); return out;
  }, (out, check) => {
    check(Math.abs(out.held.rose) < 0.1 && out.held.arm > 2, 'before it lifts off: ' + say(out.held)); check(out.way.every(([a, b, jets]) => Math.abs(a - b) < Math.max(3, b * 0.06) && jets === 5) && out.way[2][3] > out.way[0][3] + 100 && out.still.legs === 1 && out.still.body === out.still.n, 'on its way: ' + say([out.way, out.still]));
    check(!out.gone.body && !out.gone.jets, 'when it is away: ' + say(out.gone)); check(!out.compiled, `${out.compiled} shaders compiled in the middle of a battle`);
  });

  await part('smoke', 'DESERT', async t => {
    // From above, before and after: how much of the picture changes, so far from the middle of the circle
    __ewDebug.flatten(); __ewDebug.setWeather('clear', 900); __ewDebug.wind(0, 0); await t.wait(900); const X = 560, Y = 250, R = 72, old = programs(); await t.look(X, Y, [0, 1, 0.05], 420);
    const ring = async k => { const out = []; for (const a of [0.3, 1.9, 3.5, 5.1]) out.push(await t.snap(X + Math.cos(a) * R * k, Y + Math.sin(a) * R * k, 0, 5)); return out; }, far = [0.1, 0.5, 0.85, 1.6], was = []; for (const k of far) was.push(await ring(k));
    __ewDebug.spawn('WEST', 'SMOKE', X, Y); await pics(2); __ewDebug.fastForward(150); await t.wait(1500); const out = { hides: [] };
    for (let i = 0; i < far.length; i++) { const now = await ring(far[i]); out.hides.push(now.reduce((s, p, j) => s + t.differs(was[i][j], p, 45) / now.length, 0)); if (!i) out.light = now.flat().reduce((s, c, _, a) => s + (c[0] + c[1] + c[2]) / 3 / a.length, 0); }
    __ewDebug.fastForward(700); await t.wait(600); out.gone = __ewScene.getObjectByName('smoke').geometry.instanceCount; out.compiled = late(old); return out;
  }, (out, check) => {
    check(out.hides.slice(0, 3).every(v => v > 0.85) && out.hides[3] < 0.2, 'hidden in the middle, half way, at the edge and outside: ' + say(out.hides)); check(out.light > 110 && out.light < 245, 'how light it is: ' + say(out.light)); check(!out.gone && !out.compiled, `${out.gone} puffs left of it, ${out.compiled} shaders compiled`);
  });

  // It stops short of the railway, on whichever side and however far off that is
  for (const seed of [7, 2, 3, 4, 5]) await part('tracks', 'COUNTRYSIDE', async t => {
    await t.wait(800); if (L()?.kind !== 'dam') return { kind: L()?.kind }; const b = __ewScene.getObjectByName('reservoir').userData.basin; const E = __ewScene.getObjectByName('dam');
    return { ends: b.ends, track: b.track(0), room: Math.min(...works('dam').map(o => Math.abs(o.p.at[0] - b.track(o.p.at[2])) - o.p.size[0] / 2)), tower: works('dam').filter(o => o.p.shape === 'spire').length };
  }, (out, check) => { if (out.kind) return; check(out.room > 8, `seed ${seed}: the wall is ${say(out)} from the tracks`); }, { seed });
})();
