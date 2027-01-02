/**
 * Tank obstacles (obstacles.ts, components/Obstacles.tsx), bought by the row.
 * What each part would have to see to fail:
 *   - shop: a row that costs nothing, or money gone for one that could not be laid: beyond
 *     the middle, on the rails, in the river, at a bridge, under an enemy, a fifth row.
 *   - round: with room beside a row a tank drives into it, or gets lost.
 *   - wall: with no way round they hold nobody, or for good, or a lorry as long as a tank.
 *   - ours: whoever laid them is held by them himself, or men on foot are.
 *   - cover: men under fire do not lie down behind them.
 *   - blast: a missile leaves them standing. And an engineer leaves those of the enemy alone.
 *   - seen: nothing stands where the rules have it, a row falls from the sky at once, both
 *     sides' look the same, or what was broken still stands there.
 */
const field = require('./field.cjs');
const both = async f => ({ WEST: await f('WEST', 1, 'EAST'), EAST: await f('EAST', -1, 'WEST') });
const sides = (out, f) => Object.entries(out).forEach(([team, o]) => f(team, o));
const pre = `const both = ${both}, D = __ewDebug; D.flatten(); D.stance('WEST', 'hold'); D.stance('EAST', 'hold');
  const there = team => D.obstacles().filter(o => o.owner === team && o.state !== 'broken');
  const lay = (team, x, ys) => { const ok = ys.map(y => D.spawn(team, 'OBSTACLE', x, y)); D.fastForward(240); return ok.every(Boolean); };
  const WALL = [180, 258, 336, 414];
  // One of \`foe\` drives at it: ticks until it is 90 px beyond, and how far it strayed from its way
  const drive = async (foe, type, s, x, from = 110) => {
    D.stance(foe, 'advance'); D.spawn(foe, type, x + s * from, 300); let n = 0, off = 0;
    for (; n < 2500; n += 5) { const u = t.men(foe, type)[0]; if (!u || (x - u.x) * s > 90) break; off = Math.max(off, Math.abs(u.y - 300)); D.fastForward(5); }
    D.stance(foe, 'hold'); await t.clear(); return { n, off: Math.round(off) };
  };`;
const part = f => `async t => { ${pre} return both(${f}); }`;

field({
  ground: async t => {
    const D = __ewDebug, buy = (x, y) => { const had = D.obstacles().length; D.spawn('WEST', 'OBSTACLE', x, y); return D.obstacles().length - had; };
    const river = [...D.riverSegs].filter(s => s.y > 170 && s.y < 420).sort((a, b) => Math.min(...D.bridges.map(o => Math.abs(o.y - b.y))) - Math.min(...D.bridges.map(o => Math.abs(o.y - a.y))))[0], bridge = D.bridges[0];
    const rail = D.railX(250);
    const out = { river: buy(river.x, river.y), bridge: buy(bridge.x - 72, bridge.y) + buy(bridge.x + 72, bridge.y), rail: buy(rail, 250) };
    return out;
  },
  shop: part(`async (team, s, foe) => {
    D.flatten(); const x = 400 - s * 90, cash = () => D.purse()[team], out = {};
    const buy = async (bx, y) => { D.setMoney(team, 1000); const had = there(team).length, m = cash(); D.buy(team, 'OBSTACLE', bx, y); D.fastForward(1); return [there(team).length - had, Math.round(m - cash())]; };
    out.row = await buy(x, 250); out.beyond = await buy(400 + s * 60, 250);
    D.spawn(foe, 'TANK', x - s * 60, 340); out.under = await buy(x - s * 60, 340); await t.clear();
    for (const y of [180, 336, 410]) await buy(x, y);
    out.standing = there(team).length; out.fifth = await buy(x - s * 70, 300);
    D.flatten(); return out;
  }`),
  round: part(`async (team, s, foe) => {
    const x = 400 - s * 110; D.flatten(); const ok = lay(team, x, [300]);
    const r = await drive(foe, 'TANK', s, x), left = there(team).length; D.flatten();
    return { ok, ...r, left };
  }`),
  wall: part(`async (team, s, foe) => {
    const x = 400 - s * 110, out = {};
    for (const type of ['TANK', 'JEEP', 'MAMMOTH']) {
      D.flatten(); const open = (await drive(foe, type, s, x)).n;
      const ok = lay(team, x, WALL), r = await drive(foe, type, s, x);
      out[type] = { ok, open, held: r.n - open, broke: 12 - there(team).length };
    }
    D.flatten(); return out;
  }`),
  ours: part(`async (team, s, foe) => {
    const x = 400 - s * 110, out = {};
    for (const [who, type, dir] of [[team, 'TANK', -s], [foe, 'SOLDIER', s]]) {
      D.flatten(); const open = (await drive(who, type, dir, x)).n;
      lay(team, x, WALL); out[type] = 999;
      for (let i = 0; i < 3 && out[type] > 24; i++) out[type] = Math.min(out[type], (await drive(who, type, dir, x)).n - open); // a crate on the way may have tempted him
       out[type + 'left'] = there(team).length;
    }
    D.flatten(); return out;
  }`),
  cover: part(`async (team, s, foe) => {
    const x = 400 - s * 110; D.flatten(); lay(team, x, [300]);
    D.stance(team, 'advance'); D.spawn(team, 'SOLDIER', x - s * 60, 300); D.spawn(foe, 'TRANSPORT', x + s * 130, 300);
    let got = null; const ids = there(team).map(o => o.id);
    for (let i = 0; i < 120 && !got; i++) { D.hurt(foe, 1); D.fastForward(4); const u = t.men(team).find(u => u.cover && ids.includes(u.coverId)); if (u) got = Math.round((u.x - x) * s); }
    D.stance(team, 'hold'); await t.clear(); D.flatten(); return { got };
  }`),
  blast: part(`async (team, s, foe) => {
    const x = 400 - s * 110, out = {}; D.flatten(); lay(team, x, [300]);
    D.spawn(foe, 'MISSILE_STRIKE', x, 300); D.fastForward(700); out.missile = there(team).length;
    await t.clear(); D.flatten(); lay(team, x, [300]);
    D.stance(foe, 'advance'); D.spawn(foe, 'ENGINEER', x + s * 90, 300);
    for (let i = 0; i < 300 && there(team).length; i++) D.fastForward(8);
    out.engineer = there(team).length; await t.clear();
    D.flatten(); lay(team, x, [300]); D.stance(foe, 'hold'); D.stance(team, 'advance'); D.spawn(team, 'ENGINEER', x - s * 50, 300); D.fastForward(600); out.own = there(team).length;
    D.stance(team, 'hold'); await t.clear(); D.flatten(); return out;
  }`),
  seen: part(`async (team, s, foe) => {
    const x = 400 - s * 110, g = __ewScene.getObjectByName('obstacles'), M = new __ewCamObj.matrixWorld.constructor(), C = {};
    // Every piece one can see: where, how high, and its colour
    const pieces = () => { const l = []; for (const m of g.children) for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); const e = M.elements; if (Math.hypot(e[0], e[1], e[2]) < 0.01) continue; const c = m.instanceColor.array; l.push([e[12], e[14], e[13], c[i * 3], c[i * 3 + 1], c[i * 3 + 2]]); } return l.filter(p => Math.hypot(p[0] - x, p[1] - 300) < 60); };
    const settled = async () => { for (let i = 0; i < 90; i++) await t.frame(); };
    D.flatten(); await t.skip(2); const before = pieces().length;
    D.spawn(team, 'OBSTACLE', x, 300); await t.skip(1); const first = pieces().length;
    D.fastForward(300); await settled(); const all = pieces(), at = there(team);
    const standing = at.map(o => all.filter(p => Math.hypot(p[0] - o.x, p[1] - o.y) < 15).length), high = Math.max(...all.map(p => p[2]));
    const paint = all.filter(p => team === 'WEST' ? p[5] > p[3] * 1.6 : p[3] > p[5] * 1.6 && p[3] > p[4] * 2).length;
    D.spawn(foe, 'MISSILE_STRIKE', x, 300); D.fastForward(700); await settled();
    const after = Math.max(0, ...pieces().map(p => p[2])); await t.clear(); D.flatten();
    return { before, first, all: all.length, standing, high: Math.round(high), paint, after: Math.round(after) };
  }`),
}, {
  ground: (f, check) => { check(f.river === 0, 'a row stands in the river'); check(f.bridge === 0, 'a row blocks a bridge'); check(f.rail === 0, 'a row stands on the rails'); },
  shop: (out, check) => sides(out, (team, f) => {
    check(f.row[0] === 3 && f.row[1] === 50, `${team}: a row is ${f.row[0]} pieces for $${f.row[1]}`);
    for (const k of ['beyond', 'under', 'fifth']) check(f[k][0] === 0 && f[k][1] <= 0, `${team}, ${k}: ${f[k][0]} pieces laid, $${f[k][1]} gone`);
    check(f.standing === 12, `${team} has ${f.standing} standing after four rows`);
  }),
  round: (out, check) => sides(out, (team, f) => check(f.ok && f.left === 3 && f.off > 35 && f.n < 1200, `${team}'s row: the tank strayed ${f.off} px, took ${f.n} ticks and left ${f.left} of 3`)),
  wall: (out, check) => sides(out, (team, f) => {
    for (const [type, r] of Object.entries(f)) check(r.ok && r.held > 30 && r.held < 900 && r.broke > 0, `${team}'s wall held a ${type} for ${r.held} ticks, ${r.broke} broke`);
    check(f.JEEP.held > f.TANK.held * 1.4 && f.TANK.held > f.MAMMOTH.held * 1.4, `${team}'s wall: jeep ${f.JEEP.held}, tank ${f.TANK.held}, Mammoth ${f.MAMMOTH.held} ticks`);
  }),
  ours: (out, check) => sides(out, (team, f) => {
    check(Math.abs(f.TANK) < 25 && f.TANKleft === 12, `${team}'s own wall costs its tank ${f.TANK} ticks, ${f.TANKleft} of 12 left`);
    check(Math.abs(f.SOLDIER) < 60 && f.SOLDIERleft === 12, `${team}'s wall costs a man on foot ${f.SOLDIER} ticks, ${f.SOLDIERleft} of 12 left`);
  }),
  cover: (out, check) => sides(out, (team, f) => check(f.got !== null && f.got < 8, `${team}: no man behind the obstacles (${f.got})`)),
  blast: (out, check) => sides(out, (team, f) => {
    check(f.missile === 0, `${f.missile} of ${team}'s three outlived a missile`);
    check(f.engineer === 0, `the engineer left ${f.engineer} of ${team}'s three`);
    check(f.own === 3, `${team}'s engineer cut up his own side's: ${f.own} left`);
  }),
  seen: (out, check) => sides(out, (team, f) => {
    check(f.before === 0 && f.first < f.all, `${team}: ${f.before} pieces before, ${f.first} at once, ${f.all} in the end`);
    check(f.standing.every(n => n >= 6) && f.high > 9, `${team}: pieces where they stand ${f.standing}, ${f.high} high`);
    check(f.paint >= 3, `${team}'s do not say whose they are: ${f.paint} painted pieces`);
    check(f.after < 6, `${team}'s are still ${f.after} high after a missile`);
  }),
}, { seed: 7 });
