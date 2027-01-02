/**
 * The hills. In the rules one is "on the hill" within 0.7 of its size, shoots further from there
 * and pays for it with a slow climb. Before this test:
 *   - A hill was a bald dome. At the line where the rules count somebody as being up there, he
 *     stood a good third of the way up its side.
 *   - Nothing showed the slow climb: wheels turned as far as the car went, nobody leaned into it.
 *   - A shell on a hill left a black spot, and whoever held it might as well have stood in a field.
 *
 * Now there are ramps on the sides the armies come from and cliffs on the others, and who stands
 * on a ledge stands on it; stones come down and lie at the foot; wheels spin; a telescope goes up
 * on a hill that is held and looks at the nearest enemy; a crater takes the ledges along.
 *
 * Names on the command line run only those parts.
 */
const field = require('./field.cjs');

const HELP = `
  const mem = () => __ewScene.getObjectByName('heights').userData.mem, pics = async n => { for (let i = 0; i < n; i++) await t.frame(); };
  // The shaders of the hills and what lies on them. Whoever fights there brings his own, and they are not what is asked about
  const programs = () => { const all = new Set(); for (const n of ['hill', 'heights']) __ewScene.traverse(o => { if (o.name === n) o.traverse(m => { for (const k of __ewGL.properties.get(m.material ?? {})?.programs?.keys?.() ?? []) all.add(k); }); }); return all; }, every = () => new Set(__ewGL.info.programs.map(p => p.cacheKey)), late = old => [...programs()].filter(k => !old.has(k)).map(k => k.slice(-60).replace(/[^a-z0-9]+/gi, ' ')).join(' | ');
  // The ground as it is drawn: the highest thing of a hill under a spot, 0 beside it
  const land = []; __ewScene.traverse(o => { if (o.isMesh && o.parent?.name === 'hill' && o.geometry.getAttribute('aTint')) { o.updateWorldMatrix(true, false); land.push(o); } });
  const V = __ewCamObj.position.constructor, high = (x, y) => { __ewRaycaster.set(new V(x, 300, y), new V(0, -1, 0)); return Math.max(0, __ewRaycaster.intersectObjects(land, false)[0]?.point.y ?? 0); };
  const line = y => __ewDebug.railX(y);
  const put = async (team, type, x, y) => { const had = new Set(t.men(team, type).map(u => u.id)); __ewDebug.stance(team, 'hold'); __ewDebug.spawn(team, type, x, y); const u = await t.until(() => t.men(team, type).find(u => !had.has(u.id)), 9000); await t.until(() => t.hull(u.id), 9000); for (const o of t.men(team, type)) if (!had.has(o.id)) __ewDebug.shove(o.id, x, y); return u.id; };
  const bang = async (x, y) => { const n = __ewDebug.fxStats.fireballs; __ewDebug.plant('barrel', x, y); __ewDebug.ignite(x, y); await t.until(() => { if (__ewDebug.fxStats.fireballs > n) return true; __ewDebug.fastForward(2); return false; }, 20000); await pics(2); };
  const hills = () => [...__ewDebug.hills].sort((a, b) => b.size - a.size);
`;
const page = (f, more = '') => { const s = String(f), at = s.indexOf('{') + 1; return s.slice(0, at) + HELP + more + s.slice(at); };
const say = f => JSON.stringify(f, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v);
const only = process.argv.slice(2).filter(a => !a.startsWith('--')), part = async (name, map, look, judge, { also, ...more } = {}) => { if (!only.length || only.includes(name)) await field({ [name]: page(look, also) }, { [name]: judge }, { map, ...more }); };

(async () => {
  for (const [map, seed] of [['COUNTRYSIDE', 7], ['DESERT', 7], ['WINTER', 7], ['VOLCANO', 7], ['URBAN', 7], ['MOON', 7]]) await part('shape', map, async t => {
    const out = { line: [], drop: [], ramp: [], feet: [] }; await t.wait(900); const rails = y => line(y);
    for (const h of hills()) {
      const clear = (x, y) => { const r = rails(y); return (r == null || Math.abs(r - x) > 50) && y > 100 && y < 450; }, walk = (a, from, to, step) => { const l = []; for (let k = from; k <= to; k += step) l.push(high(h.x + Math.cos(a) * h.size * k, h.y + Math.sin(a) * h.size * k)); return l; };
      for (const a of [0, Math.PI]) if (clear(h.x + Math.cos(a) * h.size * 0.68, h.y)) {
        out.line.push(high(h.x + Math.cos(a) * h.size * 0.68, h.y)); const l = walk(a, 0.3, 1.05, 3 / h.size); out.ramp.push(Math.max(...l.slice(1).map((v, i) => Math.abs(v - l[i]))));
      }
      let most = 0; for (let a = 1.1; a < 2.1; a += 0.1) { const l = walk(a, 0.5, 1, 2 / h.size); most = Math.max(most, ...l.slice(1).map((v, i) => l[i] - v)); } out.drop.push(most);
    }
    // A man on a ledge, as near its edge as not
    const spots = []; for (const h of hills()) for (let a = 1; a < 5.4; a += a > 2.2 && a < 4 ? 1.9 : 0.17) for (const k of [0.66, 0.78, 0.88]) { const x = h.x + Math.cos(a) * h.size * k, y = h.y + Math.sin(a) * h.size * k; if (y < 440 && y > 104 && Math.abs(line(y) - x) > 40 && Math.abs(high(x + 2, y) - high(x - 2, y)) < 1 && Math.abs(high(x, y + 2) - high(x, y - 2)) < 1) spots.push([x, y]); }
    const id = await put('WEST', 'MEDIC', 200, 200); for (const [x, y] of spots.filter((_, i) => i % Math.ceil(spots.length / 12) === 0)) { __ewDebug.shove(id, x, y); await pics(2); const u = t.men('WEST').find(u => u.id === id), at = t.at(t.hull(id)); out.feet.push(at[1] - high(at[0], at[2])); }
    return out;
  }, (out, check) => {
    const mean = l => l.reduce((s, v) => s + v, 0) / l.length;
    check(out.line.length && mean(out.line) > 18.5, `${map}: where the rules say he is up there, he is at ${say(out.line)} of 40`); check(Math.max(...out.ramp) < 4.6, `${map}: a wall where the armies go up: ${say(out.ramp)}`);
    check(out.drop.filter(v => v > 4).length >= out.drop.length * 0.5, `${map}: no cliffs: ${say(out.drop)}`); check(out.feet.length >= 3 && out.feet.every(v => Math.abs(v) < 1.6), `${map}: on a ledge he stands ${say(out.feet)} over it`);
  }, { seed });

  // One side at a time: a call into the page has four minutes
  for (const team of ['WEST', 'EAST']) await part('climb', 'DESERT', async t => {
    const out = {}; await t.wait(1200); const old = every(), h = hills().find(h => h.x > h.size + 30 && h.x < 770 - h.size && [0, Math.PI].every(a => { const r = line(h.y); return r == null || Math.abs(r - h.x - Math.cos(a) * h.size) > 50; })); if (!h) return { hill: null };
    const s = team === 'WEST' ? -1 : 1; for (const [type, wheel, r] of [['JEEP', 'Rear', 3], ['TANK', 'Road2', team === 'WEST' ? 2.1 : 2.45]]) {
      const f = out[team + ' ' + type] = { stones: 0, fell: 0 }, had = new Set(mem().stones.filter(s => s.on)), id = await put(team, type, h.x + s * (h.size + 4), h.y), w = await t.until(() => t.bone(id, wheel), 9000); __ewDebug.stance(team, 'advance'); await pics(3);
      const from = new Map(), look = () => { for (const k of mem().stones) if (k.on === 2 && !from.has(k)) from.set(k, k.y); }, x = () => t.at(t.hull(id))[0], out_ = () => Math.abs(x() - h.x) / h.size; let a = null, b = null, way = 0, was = null; // `way`: along the slope, not along the map
      for (let i = 0; i < 400 && out_() > 0.55; i++) { await t.skip(2); look(); if (!a && out_() < 0.9) a = w.rotation.z; if (a != null && out_() > 0.6) { const p = t.at(t.hull(id)); if (was) way += t.apart(p, was); was = p; b = w.rotation.z; } if (!t.men(team).length) break; }
      f.turns = way ? Math.abs((b - a) * r / way) : null; __ewDebug.stance(team, 'hold'); await t.until(() => { look(); return ![...from.keys()].some(k => k.on === 2); }, 15000);
      const l = [...from].filter(([k]) => k.on === 1); f.stones = l.length; f.fell = l.filter(([k, y]) => y - k.y > 2).length; f.loose = from.size; // Beside the foot of a cliff the ray from above meets the edge over it, so look a little to every side as well
      f.off = Math.max(0, ...l.map(([k]) => Math.min(...[[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].map(([a, c]) => Math.abs(k.y - high(k.x + a, k.z + c) - k.r * 0.4))))); await t.clear();
    }
    // A man puts his weight into it, up and down, whichever side he is on
    {
      const f = out[team] = {}, go = async (x, key, way) => { const id = await put(team, 'MEDIC', x, h.y), e = t.hull(id); __ewDebug.stance(team, 'advance'); let most = 0; for (let i = 0; i < 60; i++) { await t.skip(2); await t.wait(10); const m = (e.updateWorldMatrix(true, false), e.matrixWorld.elements), l = -s * m[4] / Math.hypot(m[4], m[5], m[6]); if (Math.abs(l) > Math.abs(most)) most = l; } f[key] = most; await t.clear(); };
      await go(h.x + s * h.size * 0.86, 'up'); await go(h.x - s * h.size * 0.6, 'down');
    }
    out.compiled = late(old); return out;
  }, (out, check) => {
    {
      const jeep = out[team + ' JEEP'], tank = out[team + ' TANK']; check(jeep?.turns > 1.35 && tank?.turns < 1.25 && tank.turns > 0.8, `${team}: wheels have to spin on the way up, tracks to grip: ${say([jeep?.turns, tank?.turns])}`);
      for (const f of [jeep, tank]) check(f?.stones >= 3 && f.fell >= 2 && f.off < 2.5, team + ', what they kick loose: ' + say(f)); check(out[team]?.up > 0.08 && out[team].down < -0.05, team + ', how he leans: ' + say(out[team]));
    }
    check(!out.compiled, 'shaders compiled in the middle of a battle: ' + out.compiled);
  }, { also: `const team = '${team}';` });

  await part('glass', 'DESERT', async t => {
    const out = {}; await t.wait(1200); const old = every(), h = hills().find(h => h.x > 130 && h.x < 670), i = mem().glasses.findIndex(g => Math.abs(g.hill.x - h.x) < 1 && Math.abs(g.hill.z - h.y) < 1), g = () => mem().glasses[i], heads = () => __ewScene.getObjectByName('heads');
    const size = () => { const a = heads().instanceMatrix.array, k = i * 16; return Math.hypot(a[k + 4], a[k + 5], a[k + 6]); }, looks = () => { const a = heads().instanceMatrix.array, k = i * 16; return Math.atan2(a[k + 2], a[k]); }, off = (x, y) => Math.abs(Math.atan2(Math.sin(looks() - Math.atan2(y - g().z, x - g().x)), Math.cos(looks() - Math.atan2(y - g().z, x - g().x)))), red = () => { const c = heads().instanceColor.array; return c[i * 3] > c[i * 3 + 2]; };
    out.before = size();
    for (const [team, other, s] of [['WEST', 'EAST', 1], ['EAST', 'WEST', -1]]) {
      const f = out[team] = {}; await put(team, 'MEDIC', h.x - 6, h.y); await t.until(() => size() > 0.98, 20000); f.up = size(); f.ahead = (g().x - h.x) * s / h.size; f.red = red();
      const a = [h.x + s * 120, h.y - 70], id = await put(other, 'BUNKER', ...a) ; await t.until(() => off(...a) < 0.06, 20000); f.sees = off(...a); await t.clear(); f.gone = await t.until(() => size() < 0.01, 20000) ? 0 : size();
    }
    // A blast beside it takes it down, and somebody fetches it again
    await put('WEST', 'MEDIC', h.x - 8, h.y); await t.until(() => size() > 0.98, 20000); await bang(g().x + 4, g().z + 4); const alive = () => t.men('WEST').length; out.hit = { down: await t.until(() => size() < 0.01, 15000) ? 0 : size() }; if (!alive()) await put('WEST', 'MEDIC', h.x - 8, h.y); await t.until(() => size() > 0.98, 30000); out.hit.back = size();
    out.compiled = late(old); return out;
  }, (out, check) => {
    check(!out.before, 'it stands on a hill nobody holds: ' + say(out.before)); for (const [team, red] of [['WEST', false], ['EAST', true]]) { const f = out[team]; check(f.up > 0.98 && f.ahead > 0.15 && f.red === red && f.sees < 0.07 && !f.gone, team + ', the telescope: ' + say(f)); }
    check(!out.hit.down && out.hit.back > 0.98, 'a blast beside it: ' + say(out.hit)); check(!out.compiled, 'shaders compiled in the middle of a battle: ' + out.compiled);
  });

  for (const [map, seed] of [['DESERT', 7], ['MOON', 7]]) await part('blast', map, async t => {
    const out = {}; await t.wait(1200); const old = every(), lain = mem().stones.filter(s => s.on === 1).length;
    // Where the cliff is highest
    let best = [0, 0, 0]; for (const h of hills()) for (let a = 1; a < 5.4; a += a > 2.2 && a < 4 ? 1.9 : 0.05) for (let k = 0.55; k < 0.95; k += 0.02) { const x = h.x + Math.cos(a) * h.size * k, y = h.y + Math.sin(a) * h.size * k, d = high(x, y) - high(x + Math.cos(a) * 3, y + Math.sin(a) * 3); if (d > best[2] && y < 420 && y > 110 && Math.abs(line(y) - x) > 30) best = [x, y, d]; }
    const was = new Set(mem().stones.filter(s => s.on)); await bang(best[0], best[1]); const top = new Map(); let most = 0;
    for (let i = 0; i < 20; i++) { let n = 0; for (const s of mem().stones) if (s.on === 2) { n++; top.set(s, Math.max(top.get(s) ?? -99, s.y)); } most = Math.max(most, n); await t.frame(); }
    await t.until(() => !mem().stones.some(s => s.on === 2), 40000); const l = [...top].filter(([s]) => s.on === 1); out.stones = { most, n: l.length, fell: l.reduce((a, [s, y]) => a + y - s.y, 0) / (l.length || 1), still: mem().stones.filter(s => s.on === 2).length, tracks: l.filter(([s]) => { const r = line(s.z); return r != null && Math.abs(r - s.x) < 6; }).length, lain };
    // A missile takes the ledges along: the bowl it leaves has no needles of rock in it
    const p0 = __ewDebug.fxStats.fireballs;
    for (let i = 0; i < 90 && !__ewDebug.spawn('WEST', 'MISSILE_STRIKE', best[0], best[1]); i++) await t.skip(100); await t.until(() => { if (__ewDebug.fxStats.fireballs > p0) return true; __ewDebug.fastForward(2); return false; }, 20000); await t.wait(2500); await pics(6);
    const hole = __ewScene.getObjectByName('craters').userData.slots.filter(Boolean).sort((a, b) => Math.hypot(a.x - best[0], a.z - best[1]) - Math.hypot(b.x - best[0], b.z - best[1]))[0], geo = __ewScene.getObjectByName('bowls').geometry, p = geo.getAttribute('position'), ix = geo.index, tri = ix ? ix.count / 3 : p.count / 3; let needle = 0, seen = 0; const v = k => { const i = ix ? ix.getX(k) : k; return [p.getX(i), p.getY(i), p.getZ(i)]; };
    for (let q = 0; q < tri; q++) { const c = [v(q * 3), v(q * 3 + 1), v(q * 3 + 2)]; if (c.some(v => Math.hypot(v[0] - hole.x, v[2] - hole.z) > hole.r * 0.9)) continue; seen++; for (const [a, b] of [[0, 1], [1, 2], [0, 2]]) { const d = Math.hypot(c[a][0] - c[b][0], c[a][2] - c[b][2]); if (d < 4) needle = Math.max(needle, Math.abs(c[a][1] - c[b][1]) - 1.6 * d); } }
    out.bowl = { seen, needle, r: hole.r, drop: best[2] }; // And one can aim at the front of a hill, which reaches out beyond the field
    const far = hills().find(h => h.y + h.size * 0.75 > 462 && Math.abs(line(h.y) - h.x) > 60); if (far) {
      const x = far.x, y = far.y + far.size * 0.75, n = __ewDebug.fxStats.fireballs; for (let i = 0; i < 90 && !__ewDebug.spawn('WEST', 'MISSILE_STRIKE', x, y); i++) await t.skip(100); await t.until(() => { if (__ewDebug.fxStats.fireballs > n) return true; __ewDebug.fastForward(2); return false; }, 20000); await t.wait(2500);
      const hole = __ewScene.getObjectByName('craters').userData.slots.filter(Boolean).sort((a, b) => Math.hypot(a.x - x, a.z - y) - Math.hypot(b.x - x, b.z - y))[0], bowls = __ewScene.getObjectByName('bowls');
      // Take the bowl away: where the hill is cut the picture changes, and where it still lies over it nothing does
      __ewDebug.fastForward(900); await t.look(hole.x, hole.z, [0, 1, 0.05], 160); const a = await t.snap(hole.x, hole.z, 0, 6); bowls.visible = false; await pics(2); const b = await t.snap(hole.x, hole.z, 0, 6); bowls.visible = true; await t.look(); out.beyond = { y: hole.z, shows: t.differs(a, b) };
    }
    out.compiled = late(old); return out;
  }, (out, check) => {
    if (map === 'MOON') check(out.beyond?.y > 455 && out.beyond.shows > 0.9, map + ', a hole in the front of a hill, beyond the field: ' + say(out.beyond));
    check(out.stones.most >= 4 && out.stones.n >= 4 && out.stones.fell > 5 && !out.stones.still && !out.stones.tracks && out.stones.lain > 5, map + ', a shell on the cliff: ' + say(out.stones)); check(out.bowl.seen > 50 && out.bowl.r > 15 && out.bowl.needle < 2, map + ', the hole a missile leaves in it: ' + say(out.bowl)); check(!out.compiled, 'shaders compiled in the middle of a battle: ' + out.compiled);
  }, { seed });
})();
