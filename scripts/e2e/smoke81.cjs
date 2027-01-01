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
 * Every part is a battlefield of its own, because each map has one landmark. Names on the
 * command line run only those.
 */
const field = require('./field.cjs');

const HELP = `
  const L = () => __ewDebug.landmark().now, HOME = 0, AIR = 1, LIES = 3, GONE = 4, works = n => __ewScene.getObjectByName(n).userData.bits;
  const programs = () => new Set(__ewGL.info.programs.map(p => p.cacheKey)), pics = async n => { for (let i = 0; i < n; i++) await t.frame(); };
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
    out.compiled = [...programs()].filter(k => !old.has(k)).length; return out;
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
    out.compiled = [...programs()].filter(k => !old.has(k)).length; return out;
  }, (out, check) => {
    check(!out.whole.out && Math.abs(out.whole.lean) < 0.3, 'as it stands: ' + say(out.whole)); check(out.hit.n >= 15 && out.hit.n > out.hit.first, 'hit: ' + say(out.hit)); const dir = by === 'WEST' ? 1 : -1;
    check(out.dir === dir && out.worn.lean * dir > 4, `shot at by ${by} it leans by ${say(out.worn)} and falls to ${out.dir}`);
    check(out.seen.length > 5 && out.seen.some(([top, low]) => low > top + 0.05) && out.seen.at(-1)[2] < 70 && out.seen.every(([top], i, a) => top > (i ? a[i - 1][0] : 0) - 0.005), 'on its way down: ' + say(out.seen)); check(out.lie.n > 60 && !out.lie.wrong && out.lie.far > 80 && out.lie.high < 24 && !out.lie.tracks && out.lie.stump > 8, 'what lies there: ' + say(out.lie));
    check(!out.compiled, `${out.compiled} shaders compiled in the middle of a battle`);
  }, { swap: ['@BY', by] });

  // It stops short of the railway, on whichever side and however far off that is
  for (const seed of [7, 2, 3, 4, 5]) await part('tracks', 'COUNTRYSIDE', async t => {
    await t.wait(800); if (L()?.kind !== 'dam') return { kind: L()?.kind }; const b = __ewScene.getObjectByName('reservoir').userData.basin; const E = __ewScene.getObjectByName('dam');
    return { ends: b.ends, track: b.track(0), room: Math.min(...works('dam').map(o => Math.abs(o.p.at[0] - b.track(o.p.at[2])) - o.p.size[0] / 2)), tower: works('dam').filter(o => o.p.shape === 'spire').length };
  }, (out, check) => { if (out.kind) return; check(out.room > 8, `seed ${seed}: the wall is ${say(out)} from the tracks`); }, { seed });
})();
