/**
 * The railway: what one sees has to be what the rules do. Before this test:
 *   - Men and tanks stopped at the line for no reason one could see, and there was nothing where a road crosses it.
 *   - A derailed train was gone at once. Its engine lay there as if somebody had put it down, on rails nothing had happened to.
 *   - The train looked the same with its last bit of health as with all of it.
 *
 * Now there are crossings. Their bars are down exactly when the rules hold people back, the signal
 * shows where the train will come from, the engine smokes and burns with what it has left, and a
 * derailment throws the cars to bits and bends the rails, until somebody has mended them.
 * Names on the command line run only those parts.
 */
const field = require('./field.cjs');
const MODES = { HOME: 0, LIES: 3 }; // components/loose.ts

const HELP = `
  const D = () => __ewDebug, now = () => D().train().now, X = y => D().railX(y), named = n => __ewScene.getObjectByName(n), HOME = MODE_HOME, LIES = MODE_LIES;
  const gate = () => named('crossings').userData, top = tag => Math.max(...gate().bits.filter(b => b.p.tag === tag).map(b => b.pos.y));
  const train = async (to = 0) => { D().callTrain(); for (let i = 0; i < 80 && !now(); i++) await t.skip(5); for (let i = 0; i < 900 && now() && now().dir * (now().y - to) < 0 && to; i++) await t.skip(3); return now(); };
  const through = async () => { for (let i = 0; i < 400 && now(); i++) await t.skip(20); };
  const sleepers = () => [...named('sleepers').instanceMatrix.array];
  const moved = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 16) if ([0, 12, 13, 14].some(k => Math.abs(a[i + k] - b[i + k]) > 0.01)) n++; return n; };
`.replace('MODE_HOME', MODES.HOME).replace('MODE_LIES', MODES.LIES);
const page = f => { const s = String(f), at = s.indexOf('{') + 1; return s.slice(0, at) + HELP + s.slice(at); };
const say = f => JSON.stringify(f, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v);
const only = process.argv.slice(2).filter(a => !a.startsWith('--')), part = async (name, look, judge, more = {}) => { if (!only.length || only.includes(name)) await field({ [name]: page(look) }, { [name]: judge }, { map: 'DESERT', ...more }); };

(async () => {
  await part('bars', async t => {
    await t.wait(900); const g = gate(), out = { crossings: g.over.length, idle: g.gates.map((_, i) => top('bar' + i)), held: 0, open: [], passes: 0, high: [], lamps: 0 };
    D().stance('WEST', 'advance'); D().callTrain(); for (let i = 0; i < 80 && !now(); i++) await t.skip(5);
    const was = new Map(), dir = now().dir, sent = g.over.map(() => 0);
    for (let i = 0; i < 700 && now(); i++) {
      // Squads that get to a crossing at the very time the rules begin to hold people back there
      const at = now(); g.over.forEach((c, k) => { const far = (c.y - at.y) * dir; if (sent[k] < 5 && far < 250 - sent[k] * 35) { sent[k]++; D().spawn('WEST', 'SOLDIER', c.x - 52, c.y); } });
      await t.skip(4); const tr = now(); if (!tr) break;
      g.over.forEach((c, k) => {
        const bar = Math.max(top('bar' + k * 2), top('bar' + (k * 2 + 1)));
        if (tr.cars.some(w => Math.abs(w.y - c.y) < 16)) { out.passes++; if (bar > 13) out.high.push([k, tr.y, bar]); if (g.lit[k * 2]) out.lamps++; }
        for (const m of D().roster()) { const off = c.x - m.x, old = was.get(m.id + k); if (m.team === 'WEST' && off > 12 && off < 42 && Math.abs(m.y - c.y) < 16) { const still = old && Math.hypot(old[0] - m.x, old[1] - m.y) < 0.25 ? old[2] + 1 : 0; was.set(m.id + k, [m.x, m.y, still]); if (still > 2 && (c.y - tr.y) * dir > 0) { out.held++; if (bar > 13) out.open.push([k, tr.y, m.x, bar]); } } else was.delete(m.id + k); }
      });
    }
    out.dir = dir; out.up = !!await t.until(() => g.gates.every((_, i) => top('bar' + i) > 28), 9000); out.open = out.open.slice(0, 5); out.nHigh = out.high.length; out.high = out.high.slice(0, 5); return out;
  }, (out, check) => {
    check(out.crossings >= 2 && out.idle.every(v => v > 28), 'without a train the bars are not up: ' + say(out)); check(out.held >= 10, 'nobody was held back, so this tells nothing: ' + say(out));
    check(out.open.length === 0, 'men wait at a crossing that is open: ' + say(out)); check(out.passes >= 10 && out.nHigh === 0 && out.lamps === out.passes, 'the train goes over a crossing with its bars up or its lamps out: ' + say(out)); check(out.up, 'the bars stay down after the train: ' + say(out));
  });

  await part('signals', async t => {
    await t.wait(900); const out = [];
    for (let n = 0; n < 6 && new Set(out.map(o => o.dir)).size < 2; n++) {
      const tr = await train(); if (!tr) break; const g = gate(), mine = g.masts.findIndex(m => m.dir === tr.dir), o = { dir: tr.dir, rest: top('arm' + mine) };
      o.up = !!await t.until(() => top('arm' + mine) > 36, 4000); o.before = (g.masts[mine].z - now().y) * tr.dir > 0; o.other = top('arm' + (1 - mine));
      for (let i = 0; i < 500 && now() && (g.masts[mine].z - now().y) * tr.dir > -5; i++) await t.skip(5);
      o.down = !!await t.until(() => top('arm' + mine) < 32, 4000); out.push(o); await through();
    }
    return out;
  }, (out, check) => {
    check(new Set(out.map(o => o.dir)).size === 2, 'six trains, and all from the same side: ' + say(out)); for (const o of out) check(o.up && o.before && o.down && o.other < 33, 'the signal does not say where the train comes from: ' + say(o));
  });

  await part('hurt', async t => {
    await t.wait(900); const out = {}; await train(230); let fire = null; named('gold-train').traverse(o => { if (o.userData.heat !== undefined) fire = o; });
    out.hp = now().hp; out.cold = fire.userData.heat; const c = now().cars[1]; D().spawn('EAST', 'MISSILE_STRIKE', c.x, c.y + now().dir * 20);
    for (let i = 0; i < 90 && now() && now().hp === out.hp; i++) await t.skip(3); await t.frame(); out.left = now()?.hp ?? 0; out.hot = fire.userData.heat; return out;
  }, (out, check) => { check(out.cold === 0 && out.left > 0 && out.left < out.hp * 0.35, 'the missile did not do what this needs: ' + say(out)); check(out.hot > 0.1, 'an engine that is nearly gone does not burn: ' + say(out)); });

  await part('wreck', async t => {
    await t.wait(900); const out = {}, as = sleepers(), far = async () => { await train(225); for (let i = 0; i < 200 && now() && now().dir * (now().y - 225) < 110; i++) await t.skip(2); }; await far(); await t.frame(); const d = named('derailment').userData, sides = () => { const l = []; __ewScene.traverse(o => { if (o.name === 'train-wreck') l.push(t.at(o)); }); return l; };
    out.before = { bent: d.bent.y, gone: moved(as, sleepers()) }; D().derail(); await t.until(() => sides().length >= 2, 4000); await t.frame();
    out.first = sides().map(p => Math.abs(p[0] - X(p[2]))); await t.until(() => { const l = d.bits.filter(b => b.mode === LIES).length; return l && l === d.bits.length && d.bent.y > 0.95; }, 12000); await t.wait(1500);
    out.bent = d.bent.y; out.at = d.bent.x - (D().wrecks.find(w => w.of === 'locomotive')?.y ?? 999); out.gone = moved(as, sleepers()); out.bits = d.bits.length; out.lie = d.bits.filter(b => b.mode === LIES).length;
    out.high = Math.max(...d.bits.map(b => b.pos.y)); out.near = Math.min(...d.bits.map(b => Math.abs(b.pos.x - X(b.pos.z)))); out.wide = Math.max(...d.bits.map(b => Math.abs(b.pos.x - X(b.pos.z))));
    const rules = D().wrecks; out.rules = rules.length; out.miss = sides().map(p => Math.min(...rules.map(w => Math.hypot(w.x - p[0], w.y - p[2])))); out.last = sides().map(p => Math.abs(p[0] - X(p[2])));
    d.mem.t = 34.1; out.mended = !!await t.until(() => d.bent.y === 0 && !moved(as, sleepers()), 15000); d.mem.t = 46; out.swept = !!await t.until(() => d.bits.every(b => b.mode !== LIES), 12000);
    // The next train does not wait for that: it runs on a whole line
    await far(); D().derail(); await t.until(() => d.bent.y > 0.95, 6000); out.again = moved(as, sleepers()); await train(); out.whole = !!await t.until(() => d.bent.y === 0 && !moved(as, sleepers()), 3000); out.early = now() ? now().y : null; return out;
  }, (out, check) => {
    check(out.before.bent === 0 && out.before.gone === 0, 'the line is broken before anything happened: ' + say(out)); check(out.bent > 0.95 && Math.abs(out.at) < 20 && out.gone >= 3 && out.gone <= 14, 'the rails are not bent where the engine left them: ' + say(out));
    check(out.bits > 60 && out.lie === out.bits && out.high < 14 && out.wide < 130, 'the cars did not burst into pieces that lie about: ' + say(out)); check(out.near > 8, 'a piece of a car lies on the rails: ' + say(out));
    check(out.first.length === 2 && Math.min(...out.first) < 8 && out.miss.every(v => v < 3.5) && out.last.every(v => v > 12), 'the wrecks do not go from the line to where the rules have them: ' + say(out));
    check(out.mended && out.swept, 'nobody mended the line: ' + say(out)); check(out.again >= 3 && out.whole, 'the next train comes over bent rails: ' + say(out));
  });

  await part('shelled', async t => {
    await t.wait(900); const g = gate(), c = g.over[0], out = { all: g.bits.length, whole: g.bits.filter(b => b.mode === HOME).length }, near = g.bits.filter(b => Math.hypot(b.p.at[0] - c.x, b.p.at[2] - c.y) < 30);
    D().spawn('EAST', 'MISSILE_STRIKE', c.x + 6, c.y); for (let i = 0; i < 200 && !near.some(b => b.mode !== HOME); i++) await t.skip(2); out.hit = near.some(b => b.mode !== HOME); await t.wait(900); out.off = near.filter(b => b.mode !== HOME).length; out.near = near.length; out.far = g.bits.filter(b => !near.includes(b) && Math.hypot(b.p.at[0] - c.x, b.p.at[2] - c.y) > 150 && b.mode !== HOME).length;
    out.back = !!await t.until(() => g.bits.every(b => b.mode === HOME), 45000); return out;
  }, (out, check) => {
    check(out.whole === out.all, 'a crossing is broken before anything happened: ' + say(out)); check(out.hit && out.off >= 8 && out.far === 0, 'a missile on a crossing leaves it as it was: ' + say(out)); check(out.back, 'nobody puts the bars back: ' + say(out));
  });

  await part('feet', async t => {
    await t.wait(900); D().stance('WEST', 'hold'); const c = gate().over[0], out = {}, y0 = c.y + (c.y < 225 ? 1 : -1) * 48;
    for (const [n, x, y] of [['boards', c.x, c.y], ['ballast', X(y0), y0], ['beside', X(y0) + 20, y0]]) { D().spawn('WEST', 'TANK', x, y); const u = D().roster().at(-1); await t.frame(); D().shove(u.id, x, y); await t.wait(500); out[n] = t.at(t.hull(u.id).parent)[1]; D().kill('WEST'); await t.until(() => !D().roster().length, 4000); }
    return out;
  }, (out, check) => { check(out.boards - out.beside > 1.2 && out.boards - out.beside < 3.5 && out.ballast - out.beside > 0.6 && out.ballast - out.beside < 3, 'a tank drives through the boards and the gravel instead of over them: ' + say(out)); });
})();
