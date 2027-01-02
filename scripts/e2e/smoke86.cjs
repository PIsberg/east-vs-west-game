/**
 * The headquarters is built of loose pieces, and what happens to it is what happened in the battle. Before this test:
 *   - It changed four times a battle, from one model to the next behind a ball of fire. Between
 *     two quarters of a win nothing one saw told that the enemy was getting through.
 *   - Nobody was at home.
 *
 * Now every breakthrough knocks stones out of it, on the side where the enemy came through, every quarter
 * takes a part of it down, the men on guard aim at whoever comes near, and the sheds open for
 * what is delivered. smoke47 has the closing shot. Names on the command line run only those parts.
 */
const field = require('./field.cjs');

const HELP = `
  const D = () => __ewDebug, HOME = 0, AIR = 1, LIES = 3, hq = team => __ewScene.getObjectByName('hq:' + team), bits = team => hq(team).getObjectByName('hq-works').userData.bits;
  const out = team => bits(team).filter(o => o.p.skin && !o.p.firm && o.mode !== HOME), part = (team, tag) => { const l = bits(team).filter(o => o.p.tag === tag && !o.p.firm); return { of: l.length, up: l.filter(o => o.mode === HOME).length, high: Math.max(...l.map(o => o.pos.y)) }; };
  // Which way those face who are there, in the world, and whether they have the gun up
  const guards = (team, n) => { const m = hq(team).getObjectByName(n), e = m.instanceMatrix.array, l = []; hq(team).updateWorldMatrix(true, false); const w = hq(team).matrixWorld.elements; for (let i = 0; i < m.count; i++) { const k = Math.hypot(e[i * 16], e[i * 16 + 1], e[i * 16 + 2]); if (k < 1) continue; const x = e[i * 16 + 8] / k, z = e[i * 16 + 10] / k, px = e[i * 16 + 12], pz = e[i * 16 + 14]; l.push({ dx: w[0] * x + w[8] * z, dz: w[2] * x + w[10] * z, x: w[0] * px + w[8] * pz + w[12], y: w[2] * px + w[10] * pz + w[14] }); } return l; };
  const still = team => t.until(() => bits(team).every(o => o.mode !== AIR), 9000);
`;
const page = (f, more = '') => { const s = String(f), at = s.indexOf('{') + 1; return s.slice(0, at) + HELP + more + s.slice(at); };
const say = f => JSON.stringify(f, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v);
const only = process.argv.slice(2).filter(a => !a.startsWith('--')), part = async (name, look, judge, more) => { if (!only.length || only.includes(name)) await field({ [name]: page(look, more) }, { [name]: judge }); };

(async () => {
  for (const team of ['WEST', 'EAST']) await part('hit', async t => {
    const foe = team === 'WEST' ? 'EAST' : 'WEST', x = team === 'WEST' ? 14 : 786; await t.wait(900); D().stance(foe, 'hold'); const o = { team, whole: [out(team).length, out(foe).length] };
    for (const [n, y, score] of [['north', 185, 10], ['south', 265, 20]]) {
      const before = new Set(out(team)); D().spawn(foe, 'TRANSPORT', x, y); const u = D().roster().at(-1); D().shove(u.id, x, y); await t.wait(500);
      D().setScore(foe, score); await t.until(() => out(team).length > before.size + 4, 4000); await still(team); const l = out(team).filter(b => !before.has(b));
      o[n] = { n: l.length, z: l.reduce((s, b) => s + b.p.at[2], 0) / l.length * (team === 'WEST' ? 1 : -1), high: Math.max(...l.map(b => b.pos.y)) }; D().kill(foe); await t.until(() => !D().roster().length, 4000);
    }
    o.stage = D().hq[team]; o.other = out(foe).length; return o;
  }, (o, check) => {
    check(o.whole[0] === 0 && o.whole[1] === 0, 'a headquarters is broken before anything happened: ' + say(o)); check(o.stage === 0 && o.north.n >= 5 && o.south.n >= 5, 'a breakthrough leaves it as it was: ' + say(o));
    check(o.north.z < -8 && o.south.z > 8, 'the stones are missing somewhere else than where the enemy came through: ' + say(o)); check(Math.max(o.north.high, o.south.high) < 20 && o.other === 0, 'stones hang in the air, or the other side lost some: ' + say(o));
  }, `const team = '${team}';`);

  await part('stages', async t => {
    await t.wait(900); const all = []; const look = () => ({ stage: hq('WEST').userData.stage, ...Object.fromEntries(['hutN', 'hutS', 'tank', 'dish', 'upper', 'main'].map(k => [k, part('WEST', k)])), tilt: hq('WEST').userData.mem.tilt, guards: guards('WEST', 'guards').length + guards('WEST', 'guards-ready').length });
    all.push(look()); for (const s of [26, 51, 76]) { D().setScore('EAST', s); await t.until(() => hq('WEST').userData.stage === all.length, 4000); await t.wait(600); await still('WEST'); await t.until(() => all.length < 2 || hq('WEST').userData.mem.tilt > 1.4, 6000); all.push(look()); } return all;
  }, (o, check) => {
    const [a, b, c, d] = o, share = p => p.up / p.of; check(['hutN', 'hutS', 'tank', 'dish', 'upper'].every(k => share(a[k]) === 1) && a.tilt === 0 && a.guards >= 6, 'it is not whole at the start: ' + say(a));
    check(b.stage === 1 && b.hutN.up === 0 && b.hutN.high < 12 && share(b.hutS) === 1 && b.tilt === 0, 'a quarter: one shed is gone and the rest stands: ' + say(b)); check(c.stage === 2 && c.tank.up === 0 && c.tilt > 1.4 && share(c.hutS) === 1 && share(c.dish) === 1, 'a half: the fuel and the mast: ' + say(c));
    check(d.stage === 3 && d.hutS.up === 0 && d.dish.up === 0 && share(d.upper) > 0.2 && share(d.upper) < 0.75 && share(d.main) > 0.4, 'three quarters: half of the upper floor: ' + say(d)); check(a.guards > b.guards && b.guards > c.guards && c.guards > d.guards, 'the guard does not get thinner: ' + o.map(s => s.guards));
  });

  await part('guards', async t => {
    await t.wait(900); const o = {}; for (const [team, foe, x] of [['WEST', 'EAST', 70], ['EAST', 'WEST', 730]]) {
      D().stance(foe, 'hold'); const r = o[team] = { calm: guards(team, 'guards').length, early: guards(team, 'guards-ready').length };
      D().spawn(foe, 'TRANSPORT', x, 130); const u = D().roster().at(-1); D().shove(u.id, x, 130); const off = () => { const l = guards(team, 'guards-ready'), at = D().roster().find(v => v.id === u.id); return l.length ? Math.max(...l.map(m => Math.acos(Math.min(1, ((at.x - m.x) * m.dx + (at.y - m.y) * m.dz) / Math.hypot(at.x - m.x, at.y - m.y))))) : 9; };
      await t.until(() => off() < 0.1, 9000); r.off = off(); r.ready = guards(team, 'guards-ready').length; r.other = guards(foe, 'guards-ready').length;
      D().kill(foe); r.after = !!await t.until(() => !guards(team, 'guards-ready').length, 5000);
    } return o;
  }, (o, check) => { for (const r of Object.values(o)) check(r.calm >= 6 && r.early === 0 && r.ready === r.calm && r.off < 0.2 && r.after, 'the guard does not aim at who comes near: ' + say(o)); });

  await part('doors', async t => {
    await t.wait(900); D().stance('WEST', 'hold'); const wide = tag => Math.max(...bits('WEST').filter(o => o.p.tag === tag).map(o => o.pos.x - o.p.at[0])), o = { shut: wide('doorN') };
    const watch = async (type, y) => { D().spawn('WEST', type, 12, y); const w = { N: 0, S: 0 }; for (let i = 0; i < 40; i++) { await t.wait(60); for (const s of ['N', 'S']) w[s] = Math.max(w[s], wide('door' + s)); } return w; };
    o.man = await watch('SOLDIER', 150); o.jeep = await watch('JEEP', 150); const due = hq('WEST').userData.mem.due; o.stays = due.N; due.N = Math.min(due.N, 0.2); o.again = !!await t.until(() => wide('doorN') < 0.05, 9000); o.tank = await watch('TANK', 300); return o;
  }, (o, check) => { check(o.shut < 0.01 && Math.max(o.man.N, o.man.S) < 0.01, 'the sheds stand open for nothing: ' + say(o)); check(o.jeep.N > 2 && o.jeep.S < 0.01 && o.again && o.tank.S > 2 && o.tank.N < 0.05, 'a shed does not open for what is delivered on its side: ' + say(o)); });

  // The effects are switched: all of it is built anew and must look as it did
  await part('anew', async t => {
    await t.wait(900); D().setScore('EAST', 60); await t.until(() => hq('WEST').userData.stage === 2, 4000); await t.wait(500); await still('WEST'); const old = bits('WEST'), count = () => bits('WEST').filter(o => o.mode === HOME).length, o = { before: count() };
    [...document.querySelectorAll('button')].find(b => /FX/.test(b.textContent)).click(); o.built = !!await t.until(() => hq('WEST') && bits('WEST') !== old && hq('WEST').userData.mem.was === 2, 9000); o.air = bits('WEST').filter(b => b.mode === AIR).length; o.after = count(); o.tilt = hq('WEST').userData.mem.tilt; return o;
  }, (o, check) => check(o.built && o.air === 0 && Math.abs(o.after - o.before) <= 6 && o.tilt > 1.4, 'a switch of the effects blows it up once more, or mends it: ' + say(o)));
})();
