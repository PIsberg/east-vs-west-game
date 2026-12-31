/**
 * What lies about on the field and what becomes of it. Broken before this test or while it
 * was written:
 *   - A crate was a brown cube. Run over, three planks lay there in the same tick and were
 *     gone twelve seconds later. A barrel was a red cylinder, and blown up a dark one on its
 *     side, on the same spot.
 *   - A crater was a black disc on the grass. The rules hide men in it and slow a tank down,
 *     and both stood on it as on a table.
 */
const field = require('./field.cjs');

const HELP = `
  const store = () => __ewScene.getObjectByName('stores')?.userData.store, prop = (x, y) => [...store().props.values()].find(p => p.t.x === x && p.t.y === y), all = b => store().bits[b].filter(Boolean);
  const plant = async (type, x, y) => { __ewDebug.plant(type, x, y); return t.until(() => prop(x, y), 9000); };
  const near = (o, x, y, r) => Math.hypot(o.pos.x - x, o.pos.z - y) < r, flying = () => ['box', 'log', 'bag', 'husk'].some(b => all(b).some(o => o.mode === 1 || (b === 'husk' && o.mode === 3 && o.dv > 0)));
  const rest = () => t.until(() => !flying(), 20000), loose = ['box', 'log', 'bag'], mean = l => l.reduce((s, v) => s + v, 0) / (l.length || 1);
  // Where the picture has it, which is what the graphics card gets
  const drawn = (b, o) => { const m = __ewScene.getObjectByName('stores').children.filter(c => c.isInstancedMesh)[['box', 'log', 'bag', 'drum', 'husk'].indexOf(b)], a = m.instanceMatrix.array, k = o.i * 16; return o.i < m.count ? [a[k + 12], a[k + 13], a[k + 14], Math.hypot(a[k], a[k + 1], a[k + 2])] : null; };
  // The bowls: how low the one at this spot goes there, by the vertex next to it
  const bowls = () => __ewScene.getObjectByName('craters'), holes = () => bowls().userData.slots.filter(Boolean);
  const dug = () => __ewDebug.craters().filter(c => !c.natural), launch = async (x, y) => { for (let i = 0; i < 60 && !['WEST', 'EAST'].some(s => __ewDebug.spawn(s, 'CRUISE', x, y)); i++) await t.skip(150); };
  const strike = async (x, y, n) => { await launch(x, y); await t.until(() => { if (dug().length >= n) return true; __ewDebug.fastForward(5); return false; }, 20000); await t.until(() => holes().length >= n, 9000); };
  const low = (x, z) => { const p = bowls().getObjectByName('bowls').geometry.attributes.position.array; let d = 1e9, y = 0; for (let i = 0; i < p.length; i += 3) { const k = Math.hypot(p[i] - x, p[i + 2] - z); if (p[i + 1] > -40 && k < d) { d = k; y = p[i + 1]; } } return y; };
`;
const page = f => { const s = String(f), at = s.indexOf('{') + 1; return s.slice(0, at) + HELP + s.slice(at); };

field({
  crate: page(async t => {
    const out = {};
    await t.until(store, 9000);
    const rules = k => __ewDebug.solids().filter(o => o.type === k).length, seen = k => [...store().props.values()].filter(p => p.t.type === k && p.parts.length).length;
    out.dealt = ['crate', 'barrel'].map(k => [rules(k), seen(k)]);
    __ewDebug.flatten(); __ewDebug.setWeather('clear', 900); await t.until(() => !store().props.size, 9000);
    out.cleared = loose.concat('drum').reduce((n, b) => n + all(b).filter(o => o.mode !== 4).length, 0);

    // As big as the rules have it, and something in it
    const c = await plant('crate', 300, 300), box = c.parts.filter(o => o.p.bin === 'box');
    out.whole = { wide: Math.max(...box.map(o => Math.hypot(o.pos.x - 300, o.pos.z - 300))), size: c.t.size, foot: Math.min(...box.map(o => o.pos.y)) - c.y, goods: c.parts.filter(o => o.p.goods).length, boards: box.length };

    // Driven over from either side: the boards go the way the hull went, and stay
    out.hull = {};
    for (const [team, s, x] of [['WEST', 1, 220], ['EAST', -1, 580]]) {
      const y = 380, p = await plant('crate', x, y), f = out.hull[team] = {}, was = p.parts.map(o => o.pos.clone());
      __ewDebug.stance(team, 'advance'); __ewDebug.spawn(team, 'TANK', x - s * 60, y); const u = await t.until(() => t.men(team, 'TANK')[0], 9000); await t.skip(20); f.calm = p.parts.every((o, i) => o.pos.distanceTo(was[i]) < 0.01);
      __ewDebug.shove(u.id, x - s * 18, y); for (let i = 0; i < 60 && !p.broken; i++) await t.skip(4);
      f.broken = p.broken; f.air = p.parts.filter(o => o.mode === 1).length; await t.clear(); await rest();
      f.way = mean(p.parts.map((o, i) => (o.pos.x - was[i].x) * s)); f.far = Math.max(...p.parts.map((o, i) => o.pos.distanceTo(was[i]))); f.high = Math.max(...p.parts.map(o => o.pos.y - p.y));
      f.of = p.parts.length; await t.skip(900); f.rules = !__ewDebug.solids().some(o => o.x === x && o.y === y); f.stay = p.parts.filter(o => { const d = drawn(o.p.bin, o); return d && d[3] > 0.1 && Math.hypot(d[0] - o.pos.x, d[2] - o.pos.z) < 0.1; }).length;
    }
    return out;
  }),

  barrel: page(async t => {
    const out = {}, blasts = () => __ewDebug.fxStats.fireballs, fires = () => __ewScene.getObjectByName('stores').userData.fires;
    await t.until(store, 9000); __ewDebug.flatten(); __ewDebug.setWeather('clear', 900); await t.until(() => !store().props.size, 9000);

    // Up it goes, in flames, and comes down somewhere else, on its side
    const a = await plant('barrel', 250, 300), drum = a.drum; out.red = t.covered ? await t.covered(250, 300, 6, 2, [250, 330]) : 1;
    out.stands = [drawn('drum', drum)[1] - a.y, drum.p.size[1] / 2]; const n = blasts(); __ewDebug.ignite(250, 300); await t.until(() => blasts() > n && all('husk').length, 9000);
    const h = all('husk')[0]; let top = 0, lit = 0; await t.until(() => { top = Math.max(top, h.pos.y - a.y); if (h.mode === 1) lit = Math.max(lit, ...fires().filter(f => f.on === h).map(f => f.obj.userData.heat)); return h.mode === 3 && !h.dv; }, 20000); await t.wait(600);
    const e = h.q, up = 1 - 2 * (e.x * e.x + e.z * e.z); // of its own axis
    out.jump = { top, lit, gone: drawn('drum', drum)[3], far: Math.hypot(h.pos.x - 250, h.pos.z - 300), up: Math.abs(up), over: h.pos.y - h.p.size[0] / 2 - a.y };
    await t.until(() => fires().every(f => f.obj.userData.heat < 0.03), 20000); out.dark = Math.max(...fires().map(f => f.obj.userData.heat));

    // A tank over what is left of it
    __ewDebug.stance('WEST', 'hold'); __ewDebug.spawn('WEST', 'TANK', 100, 200); const u = await t.until(() => t.men('WEST', 'TANK')[0], 9000); const thick = h.p.size[2];
    __ewDebug.shove(u.id, h.pos.x, h.pos.z); await t.skip(2); await t.until(() => h.p.firm, 9000); out.flat = h.p.size[2] / thick; await t.clear();

    // A dump goes barrel by barrel, and the fuse shows
    const at = [[389, 292], [411, 291], [390, 310], [412, 309]], ps = []; for (const [x, y] of at) __ewDebug.plant('barrel', x, y); for (const [x, y] of at) ps.push(await t.until(() => prop(x, y), 9000));
    out.pallets = ps.filter(p => p.parts.filter(o => o.p.bin === 'box').length >= 6).length; out.alone = a.parts.length;
    const had = all('husk').length; let shook = 0; __ewDebug.ignite(389, 292);
    await t.until(() => { for (const p of ps) if (!p.broken && p.t.fuse && p.drum.size > 1.02) shook++; return ps.every(p => p.broken); }, 9000); out.dump = { husks: all('husk').length - had, shook: shook > 0 }; await rest();
    out.boards = ps.reduce((k, p) => k + p.parts.filter(o => o !== p.drum && o.mode === 3).length, 0); out.soot = Math.max(...ps.flatMap(p => p.parts.map(o => o.dark)));

    // Other effects build the scene anew. Nothing stands again, nothing goes off again
    const where = () => JSON.stringify([...all('husk'), ...all('box')].map(o => [o.mode, +o.pos.x.toFixed(2), +o.pos.y.toFixed(2), +o.pos.z.toFixed(2)])), was = where(), group = __ewScene.getObjectByName('stores');
    document.querySelector('button[title*="graphics"]').click(); await t.until(() => { const g = __ewScene.getObjectByName('stores'); return g && g !== group; }, 15000); await t.wait(1000);
    out.anew = { same: where() === was, drawn: all('husk').every(o => { const d = drawn('husk', o); return d && Math.hypot(d[0] - o.pos.x, d[2] - o.pos.z) < 0.1 && d[3] > 1; }), drums: all('drum').filter(o => drawn('drum', o)?.[3] > 0.1).length };
    return out;
  }),

  crater: page(async t => {
    const out = {};
    await t.until(() => __ewScene.getObjectByName('craters'), 9000); __ewDebug.flatten(); __ewDebug.setWeather('clear', 900); __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold'); await t.wait(300);
    // A rock beside where it will strike
    __ewDebug.plant('rock', 300, 276);
    const shaders = () => __ewGL.info.programs.filter(p => /land-|scenery/.test(p.cacheKey)).length; await t.wait(1500); out.shaders = [shaders()];
    await strike(300, 300, 1); const c = dug()[0]; await t.skip(900); // fire and smoke are gone
    const clods = () => bowls().userData.heap.clods.filter(o => o.mode === 3); await t.until(() => clods().length && !bowls().userData.heap.clods.some(o => o.mode === 1), 20000);
    out.shaders.push(shaders());
    // Does one look into it, or at the land over it? Without the bowl there is only the sky in a real hole
    await t.look(c.x, c.y, [0.05, 1, 0.3], 110); bowls().visible = false; out.open = 0;
    for (let i = 0; i < 40 && out.open < 0.6; i++) { await t.wait(100); const s = await t.snap(c.x, c.y, 0, 8); out.open = s.filter(v => v[2] > v[0] * 0.95).length / s.length; } bowls().visible = true; await t.look();
    out.at = c; out.bowl = { middle: low(c.x, c.y), lip: Math.max(...[0, 1, 2, 3, 4, 5].map(k => low(c.x + Math.cos(k + 1.6) * c.size * 1.03, c.y + Math.sin(k + 1.6) * c.size * 1.03))), out: low(c.x - c.size * 1.36, c.y), rock: low(300, 276) };
    out.clods = { lie: clods().length, far: Math.max(...clods().map(o => Math.hypot(o.pos.x - c.x, o.pos.z - c.y))), sunk: clods().filter(o => o.pos.y < low(o.pos.x, o.pos.z) - 3).length };

    // A man in it is that much lower, and a hull tips over the edge, lies level in the middle and climbs out
    out.men = {};
    for (const [team, s] of [['WEST', 1], ['EAST', -1]]) {
      const f = out.men[team] = {}; __ewDebug.spawn(team, 'SOLDIER', c.x, c.y); const m = await t.until(() => t.men(team, 'SOLDIER')[0], 9000); __ewDebug.shove(m.id, c.x, c.y); await t.until(() => t.hull(m.id) && t.at(t.hull(m.id))[1] < -1, 3000); f.man = t.at(t.hull(m.id))[1]; await t.clear();
      __ewDebug.spawn(team, 'TANK', c.x - s * 80, c.y); const u = await t.until(() => t.men(team, 'TANK')[0], 9000); await t.until(() => t.hull(u.id), 9000); f.lean = [];
      for (const d of [-1, 0, 1]) { __ewDebug.shove(u.id, c.x + s * d * c.size * 0.72, c.y); await t.skip(2); await t.wait(900); const o = t.hull(u.id); o.updateWorldMatrix(true, true); const V = o.position.constructor, a = o.localToWorld(new V(10, 0, 0)), b = o.localToWorld(new V(-10, 0, 0)), nose = (a.x - b.x) * s > 0 ? a : b; f.lean.push(nose.y - (nose === a ? b : a).y); f['y' + d] = t.at(o)[1]; }
      await t.clear();
    }

    // Other effects build the scene anew: the same hole, and nothing is thrown out a second time
    const where = () => JSON.stringify(clods().map(o => [+o.pos.x.toFixed(2), +o.pos.z.toFixed(2)])), was = where(), group = bowls(); document.querySelector('button[title*="graphics"]').click(); await t.until(() => { const g = bowls(); return g && g !== group; }, 15000); await t.wait(1000);
    out.anew = { same: where() === was && was.length > 9, deep: low(c.x, c.y), drawn: bowls().children.find(m => m.isInstancedMesh).instanceMatrix.array.filter((v, i) => i % 16 === 5 && Math.abs(v) > 0.2).length };
    return out;
  }),

  filled: page(async t => {
    const out = {}; await t.until(() => __ewScene.getObjectByName('craters'), 9000); __ewDebug.flatten(); __ewDebug.setWeather('clear', 900); await t.until(() => !holes().length, 9000); await strike(300, 300, 1); const c = dug()[0];

    // The thirteenth: the oldest closes, slowly
    for (let n = 2; n <= 12; n++) { const x = 150 + (n % 6) * 95, y = n < 7 ? 220 : 390; await strike(x, y, n); }
    out.many = holes().length; await launch(460, 300); const steps = []; await t.until(() => { __ewDebug.fastForward(1); return !dug().some(o => o.x === c.x && o.y === c.y); }, 20000);
    await t.until(() => { const v = low(c.x, c.y); if (steps.at(-1) !== v) steps.push(v); return v > -1.2; }, 20000); await t.until(() => holes().length < 13, 9000);
    out.closes = { steps: steps.length, first: steps[0], left: holes().length, rules: dug().length };
    return out;
  }),
}, {
  crater: (c, check) => {
    check(c.shaders[0] > 2 && c.shaders[0] === c.shaders[1], `the first shell has to wait for a shader: ${c.shaders}`);
    check(c.open > 0.6, `the land goes on over the hole: ${c.open}`);
    check(c.bowl.middle < -4 && c.bowl.lip > 0.5 && Math.abs(c.bowl.out) < 1.2, `a crater is no hole with a lip: ${JSON.stringify(c.bowl)}`);
    check(c.bowl.rock > -1.2, `the rock beside it hangs in the air: ${c.bowl.rock}`);
    check(c.clods.lie > 9 && c.clods.far > c.at.size && c.clods.sunk === 0, `nothing was thrown out of it: ${JSON.stringify(c.clods)}`);
    for (const team of ['WEST', 'EAST']) {
      const f = c.men[team];
      check(f.man < -4, `${team}'s man in the crater stands at ${f.man}`);
      check(f.lean[0] < -2 && Math.abs(f.lean[1]) < 2 && f.lean[2] > 2, `${team}'s tank does not dip into it and climb out: ${f.lean}`);
    }
    check(c.anew.same && c.anew.deep < -4 && c.anew.drawn > 9, `other effects, another hole: ${JSON.stringify(c.anew)}`);
  },
  filled: (c, check) => {
    check(c.many === 12 && c.closes.rules === 12 && c.closes.left === 12 && c.closes.steps > 5 && c.closes.first < -2, `the oldest one does not close bit by bit: ${c.many}, ${JSON.stringify(c.closes)}`);
  },
  crate: (c, check) => {
    for (const [i, k] of [[0, 'crates'], [1, 'barrels']]) check(c.dealt[i][0] > 0 && c.dealt[i][0] === c.dealt[i][1], `${c.dealt[i][0]} ${k} in the rules, ${c.dealt[i][1]} in the picture`);
    check(c.cleared === 0, `${c.cleared} pieces stand where the field was cleared`);
    check(c.whole.wide < c.whole.size * 1.1 && c.whole.foot > -0.1 && c.whole.foot < 1.5 && c.whole.goods > 2 && c.whole.boards > 10, `a crate is not the size the rules have it, or empty: ${JSON.stringify(c.whole)}`);
    for (const team of ['WEST', 'EAST']) {
      const f = c.hull[team];
      check(f.calm && f.broken && f.air > f.of * 0.7, `${team}'s tank goes over a crate and it does not come apart, or it did before: ${JSON.stringify(f)}`);
      check(f.way > 1 && f.far > 5 && f.far < 80 && f.high < 6, `the boards do not fly the way ${team}'s tank went and lie down: ${JSON.stringify(f)}`);
      check(f.rules && f.stay === f.of, `the rules have swept the crate and the boards went with it: ${JSON.stringify(f)}`);
    }
  },
  barrel: (b, check) => {
    check(b.red > 0.6 && Math.abs(b.stands[0] - b.stands[1]) < 0.5, `no barrel stands there: ${b.red}, ${b.stands}`);
    check(b.jump.top > 20 && b.jump.lit > 0.8 && b.jump.gone < 0.01, `it does not shoot up in flames: ${JSON.stringify(b.jump)}`);
    check(b.jump.far > 4 && b.jump.up < 0.15 && Math.abs(b.jump.over) < 2.5, `it does not come to lie on its side somewhere else: ${JSON.stringify(b.jump)}`);
    check(b.dark < 0.03, `it burns for good: ${b.dark}`);
    check(b.flat < 0.4, `a tank drives through what is left of a barrel: ${b.flat}`);
    check(b.pallets === 4 && b.alone === 1, `a dump looks like four barrels that happen to stand there: ${b.pallets}, ${b.alone}`);
    check(b.dump.husks === 4 && b.dump.shook, `the dump does not go up barrel by barrel: ${JSON.stringify(b.dump)}`);
    check(b.boards >= 24 && b.soot > 0.2, `the pallets under it are none the worse: ${b.boards}, ${b.soot}`);
    check(b.anew.same && b.anew.drawn && b.anew.drums === 0, `with other effects it stands again, or goes off again: ${JSON.stringify(b.anew)}`);
  },
});
