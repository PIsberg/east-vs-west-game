/**
 * Upgrades (upgrades.ts): for money one kind of unit gets better for the rest of the battle.
 * What each part would have to see to fail:
 *   - foot, hulls, rounds: a kind of gun that does no more damage with three steps than with none.
 *   - legs: a kind that gets no faster, or hands (medic, engineer) that do no more.
 *   - works: mines, tank obstacles, bunkers and the men out of a lorry are as they were.
 *   - air: likewise strikes, smoke, the beam, the planes and the clock of Air Command.
 *   - there: whoever is in the field or in a lorry goes without, or whoever comes later
 *     does, a wounded tank is healed by it, or another kind or the enemy gets it as well.
 *   - house: whoever is at a window goes without.
 *   - seen: the model and the ground at its feet do not say that it is better, or a man
 *     who gets new kit stops moving his limbs.
 *   - panel: the switch, a click on a card, Shift and a number, a step one cannot pay.
 *   - shop: a card without three steps, one for free or at another price, a fourth one, one
 *     without the money, or the other side getting it too.
 *   - wire: an opponent online who upgrades the other side, or something that is no unit.
 *   - march: the Long March forgets them, or takes over a save with nonsense in it.
 *   - computer: it never buys any, does so in the harnesses' baseline, or the same battle
 *     goes another way the second time.
 */
const puppeteer = require('puppeteer-core');
const field = require('./field.cjs');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';
const both = async f => ({ WEST: await f('WEST', 1, 'EAST'), EAST: await f('EAST', -1, 'WEST') });
const sides = (out, f) => Object.entries(out).forEach(([team, o]) => f(team, o));
const pre = `const both = ${both}, D = __ewDebug; D.flatten(); D.stance('WEST', 'hold'); D.stance('EAST', 'hold');
  const level = (team, type) => D.upgrades()[team][type] ?? 0;
  const upTo = (team, type, n) => { while (level(team, type) < n) { const had = level(team, type); D.setMoney(team, 5000); D.upgrade(team, type); D.fastForward(1); if (level(team, type) === had) throw new Error('no step ' + (had + 1) + ' for ' + type); } };
  const last = (team, type) => t.men(team, type).pop();
  // The same twice: as it comes, and with so many steps
  const twice = async (team, type, n, f) => { const r = []; for (const k of [0, n]) { await t.clear(); D.fastForward(240); /* what is still in the air */ D.flatten(); D.stock(); D.setWeather('clear', 600); D.stance('WEST', 'hold'); D.stance('EAST', 'hold'); upTo(team, type, k); r.push(await f(k)); } await t.clear(); D.stock(); return r; };
  // The middle of a lane so long that the gold train does not run through, in their own half if there is room
  const lane = (s, long) => { const home = 400 - s * 90, free = []; for (let x = long / 2 + 15; x < 785 - long / 2; x += 5) if (Math.abs(D.railX(300) - x) > long / 2 + 45) free.push(x); if (!free.length) throw new Error('no room beside the rails'); return free.sort((a, b) => Math.abs(a - home) - Math.abs(b - home))[0]; };
  const ratio = ([a, b]) => Math.round(b / a * 100) / 100;
  // What 'team' does to one of 'foe' in so many ticks, both of them made whole again all the time
  const harm = async (team, s, foe, type, target, far, ticks) => {
    const x = lane(s, far); D.spawn(team, type, x - s * far / 2, 300); if (type === 'BUNKER') D.fastForward(900);
    D.spawn(foe, target, x + s * far / 2, 300); D.fastForward(1); let sum = 0, was = 0, shot = 0; harm.gap = 0; // the longest wait between two shots
    for (let n = 0; n < ticks; n += 3) { const m = last(team, type), cd = m?.cooldown ?? 0; if (cd > was) { if (shot) harm.gap = Math.max(harm.gap, n - shot); shot = n; } was = cd; D.hurt('WEST', 1); D.hurt('EAST', 1); D.fastForward(3); const u = last(foe, target); if (!u) return -1; sum += Math.max(0, u.max - u.health); if (n % 600 === 0) await t.wait(0); }
    return sum;
  };`;
const part = f => `async t => { ${pre} return both(${f}); }`;
const guns = list => part(`async (team, s, foe) => {
    const out = {};
    for (const [type, share, ticks, target = 'TRANSPORT'] of ${JSON.stringify(list)}) {
      const far = Math.min(300, Math.round(D.unitConfig(type).range * share));
      const gaps = [], did = await twice(team, type, 3, async () => { const d = await harm(team, s, foe, type, target, far, ticks); gaps.push(harm.gap); return d; }); out[type] = ratio(did);
      if (type === 'SNIPER') out.bolt = ratio(gaps); // he takes another way through the rules when he misses
      if (!(out[type] > 1.1 && out[type] < 2)) out[type + ' did'] = did.map(Math.round);
    }
    return out;
  }`);
// How much more it ought to be, roughly: luck has its share in every shot
const MORE = { SNIPER: 1.15, FLAMETHROWER: 1.12 };
const louder = (out, check) => sides(out, (team, f) => { for (const [type, r] of Object.entries(f)) if (type === 'bolt') check(near(r, 0.75, 0.06), `${team}'s sniper with a quick bolt waits ${r} times as long`); else if (!/ did$/.test(type)) check(r > (MORE[type] ?? 1.3) && r < 2.2, `${team}: three steps make ${type} do ${r} times the damage`); });

const PARTS = {
  foot: guns([['SOLDIER', 0.6, 1800], ['SNIPER', 0.3, 4000], ['SPECIAL_FORCES', 0.6, 1800], ['FLAMETHROWER', 0.6, 1200]]),
  hulls: guns([['JEEP', 0.6, 1800], ['TANK', 0.6, 2400], ['MAMMOTH', 0.6, 2400], ['APC', 0.6, 1800], ['BUNKER', 0.5, 1800]]),
  // These never stand still, or hardly ever hit: so the round itself, and the wait for the next
  rounds: part(`async (team, s, foe) => {
    const out = {};
    for (const [type, target] of [['ANTI_AIR', 'ZEPPELIN'], ['HELICOPTER', 'TRANSPORT'], ['FIGHTER', 'TRANSPORT'], ['DRONE', 'TRANSPORT'], ['MORTAR', 'TRANSPORT'], ['ARTILLERY', 'TRANSPORT'], ['ROCKET_LAUNCHER', 'TRANSPORT'], ['TESLA', 'SPECIAL_FORCES']]) {
      const [a, b] = await twice(team, type, 3, async () => {
        if (type === 'TESLA') upTo(foe, target, 1); // or one bolt kills him, whatever the coil
        const far = type === 'TESLA' ? 110 : 160, x = lane(s, far), sees = type === 'DRONE' || type === 'TESLA'; D.spawn(team, type, x - s * far / 2, 300); D.spawn(foe, target, x + s * far / 2, 300); let hit = 0, wait = 0;
        for (let n = 0; n < (wait > 300 ? 900 : 450); n++) { D.hurt('WEST', 1); D.hurt('EAST', 1); D.fastForward(1); if (sees) { const u = last(foe, target); if (!u) return [-1, -1]; hit = Math.max(hit, u.max - u.health); } /* a bomb right above him, a bolt: nothing flies */ else for (const r of D.rounds()) if (r.team === team && r.type === type) hit = Math.max(hit, r.damage); wait = Math.max(wait, last(team, type)?.cooldown ?? 0); }
        return [hit, wait];
      });
      out[type] = [ratio([a[0], b[0]]), ratio([a[1], b[1]])];
    }
    return out;
  }`),
  legs: part(`async (team, s, foe) => {
    const out = {};
    for (const type of ['SOLDIER', 'FLAMETHROWER', 'MEDIC', 'ENGINEER', 'JEEP', 'TRANSPORT', 'TANK', 'APC', 'HELICOPTER']) {
      out[type] = ratio(await twice(team, type, 3, async () => { D.spawn(team, type, 400 - s * 360, 300); D.stance(team, 'advance'); const far = []; let u = last(team, type); for (let i = 0; i < 40; i++) { D.fastForward(10); const now = last(team, type); far.push(Math.hypot(now.x - u.x, now.y - u.y)); u = now; } return far.sort((a, b) => a - b)[20]; })); // as it goes most of the time
    }
    for (const [type, patient] of [['MEDIC', 'SOLDIER'], ['ENGINEER', 'TANK']]) out[type + 'hands'] = ratio(await twice(team, type, 2, async () => {
      D.spawn(team, patient, 400 - s * 150, 300); D.spawn(team, type, 400 - s * 162, 300); D.fastForward(120); let sum = 0;
      for (let n = 0; n < 100; n++) { D.hurt(team, 0.2); const a = last(team, patient).health; D.fastForward(12); sum += last(team, patient).health - a; }
      return sum;
    }));
    return out;
  }`),
  works: part(`async (team, s, foe) => {
    const out = {};
    out.mine = ratio(await twice(team, 'MINE_TANK', 3, async () => {
      const x = lane(s, 120); D.spawn(team, 'MINE_TANK', x, 300); D.fastForward(200); D.spawn(foe, 'MAMMOTH', x + s * 8, 300); // on top of it
      let low = 1e9, max = 0; for (let i = 0; i < 200; i++) { D.fastForward(5); const u = last(foe, 'MAMMOTH'); if (!u) return 0; low = Math.min(low, u.health); max = u.max; } return max - low;
    }));
    const mine = () => D.obstacles().filter(o => o.owner === team);
    out.steel = await twice(team, 'OBSTACLE', 2, async k => { D.spawn(team, 'OBSTACLE', 400 - s * 110, 300); D.fastForward(240); const r = [mine().length, mine()[0].health]; if (!k) { upTo(team, 'OBSTACLE', 1); r.push(mine()[0].health / r[1]); } return r; });
    out.bunker = await twice(team, 'BUNKER', 1, async () => { D.spawn(team, 'BUNKER', 400 - s * 150, 300); D.fastForward(900); const u = last(team, 'BUNKER'); return [u.health, u.max]; });
    out.fresh = await twice(team, 'TRANSPORT', 2, async () => {
      D.stance(team, 'advance'); D.spawn(team, 'SOLDIER', 400 - s * 212, 300); D.spawn(team, 'TRANSPORT', 400 - s * 200, 300);
      for (let i = 0; i < 200 && last(team, 'SOLDIER'); i++) D.fastForward(2);
      if (last(team, 'SOLDIER')) return 'never got in';
      D.spawn(foe, 'TRANSPORT', 400 + s * 20, 300);
      for (let i = 0; i < 300 && !last(team, 'SOLDIER'); i++) D.fastForward(2);
      return last(team, 'SOLDIER')?.fresh ?? 'never got out';
    });
    return out;
  }`),
  air: part(`async (team, s, foe) => {
    const out = {}, cloud = () => D.clouds().filter(c => c.team === team).pop();
    for (const type of ['SMOKE', 'SATELLITE']) { const [a, b] = await twice(team, type, 3, async () => { D.spawn(team, type, 400, 300); return cloud(); }); out[type] = [b.radius / a.radius, b.life / a.life]; }
    for (const type of ['AIRSTRIKE', 'MISSILE_STRIKE', 'CRUISE', 'GUNSHIP', 'SATELLITE']) out[type + 'hit'] = ratio(await twice(team, type, 3, async () => {
      let shell = 0; // what falls: the warhead itself, not how near it came
      upTo(foe, 'MAMMOTH', 1); D.spawn(foe, 'MAMMOTH', 400 + s * 120, 300); D.fastForward(2); // in extra plates, or a cruise missile is the end of it
      D.spawn(team, type, 400 + s * 120, 300); let sum = 0;
      for (let n = 0; n < 1100; n += 5) { D.hurt(foe, 1); D.fastForward(5); for (const r of D.rounds()) if (r.team === team) shell = Math.max(shell, r.damage); const u = last(foe, 'MAMMOTH'); if (!u) return -1; sum += u.max - u.health; }
      return shell || sum;
    }));
    out.planes = ratio(await twice(team, 'AIRSTRIKE', 1, async () => { D.spawn(team, 'AIRSTRIKE', 400, 300); return D.planes().filter(f => f.team === team && f.type === 'AIRSTRIKE').pop().health; }));
    for (const type of ['AIRSTRIKE', 'CRUISE']) out[type + 'clock'] = ratio(await twice(team, type, 3, async () => { if (!D.spawn(team, type, 400, 300)) return 0; let n = 0; while (n < 20000 && !D.spawn(team, type, 400, 300)) { D.fastForward(20); n += 20; } return n; }));
    out.mercy = await twice(team, 'NUKE', 3, async () => { D.spawn(team, 'TANK', 400 + s * 60, 300); D.spawn(team, 'NUKE', 400 + s * 60, 300); for (let n = 0; n < 1200; n++) { D.fastForward(1); const u = last(team, 'TANK'); if (!u) return 0; if (u.health < u.max - 1) return u.health / u.max; /* the blow itself: a train it derails may hit him again */ } return 1; });
    return out;
  }`),
  there: part(`async (team, s, foe) => {
    const out = {}, man = () => last(team, 'SOLDIER'); await t.clear(); D.flatten(); D.stock();
    D.spawn(team, 'TANK', 400 - s * 200, 300); D.spawn(team, 'TANK', 400 - s * 260, 300); D.spawn(team, 'JEEP', 400 - s * 200, 360); D.spawn(foe, 'TANK', 400 + s * 330, 60);
    const all = () => ({ tanks: t.men(team, 'TANK'), jeep: last(team, 'JEEP'), foe: last(foe, 'TANK') }), was = all();
    D.hurt(team, 0.5); upTo(team, 'TANK', 1); const now = all(); D.spawn(team, 'TANK', 400 - s * 300, 300); const late = last(team, 'TANK');
    Object.assign(out, { tanks: now.tanks.map(u => u.max / was.tanks[0].max), wounded: now.tanks[0].health / now.tanks[0].max, late: late.max / was.tanks[0].max, whole: late.health / late.max, jeep: now.jeep.max / was.jeep.max, foe: now.foe.max / was.foe.max, grades: [now.tanks[0].grade, late.grade, now.jeep.grade, now.foe.grade] });
    await t.clear(); D.stance(team, 'advance'); D.spawn(team, 'SOLDIER', 400 - s * 212, 300); const stock = man().max; D.spawn(team, 'TRANSPORT', 400 - s * 200, 300);
    for (let i = 0; i < 200 && man(); i++) D.fastForward(2);
    out.aboard = !man(); upTo(team, 'SOLDIER', 1); D.spawn(foe, 'TRANSPORT', 400 + s * 20, 300);
    for (let i = 0; i < 300 && !man(); i++) D.fastForward(2);
    out.rider = (man()?.max ?? 0) / stock; return out;
  }`),
  house: async t => {
    const D = __ewDebug, b = D.buildings[0], men = () => t.men('WEST', 'SOLDIER'); await t.clear(); D.stock(); D.stance('WEST', 'advance');
    for (let i = 0; i < 4; i++) D.spawn('WEST', 'SOLDIER', b.x - 30, b.y + i * 6 - 9);
    const stock = men()[0].max;
    for (let i = 0; i < 300 && men().length; i++) D.fastForward(2);
    const inside = 4 - men().length; D.setMoney('WEST', 5000); D.upgrade('WEST', 'SOLDIER'); D.fastForward(1);
    for (let k = 0; k < 4 && !men().length; k++) { D.stock.call(null, true); D.spawn('EAST', 'MISSILE_STRIKE', b.x, b.y); for (let i = 0; i < 300 && !men().length; i++) D.fastForward(3); }
    return { inside, out: men().map(u => u.max / stock) };
  },
  seen: part(`async (team, s, foe) => {
    const out = {}, M = new __ewCamObj.matrixWorld.constructor();
    const marks = () => { const m = __ewScene.getObjectByName('grades'); let n = 0; for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); if (Math.hypot(M.elements[0], M.elements[1], M.elements[2]) > 0.01) n++; } return n; };
    const size = id => { let n = 0; t.hull(id)?.traverse(o => { if (o.isSkinnedMesh) n += o.geometry.getAttribute('position').count; }); return n; };
    await t.clear(); D.flatten(); D.stock();
    for (const type of ['TANK', 'SOLDIER', 'TRANSPORT', 'HELICOPTER']) {
      await t.clear(); D.spawn(team, type, 400 - s * 300, 300); const id = last(team, type).id;
      await t.until(() => size(id), 9000); await t.skip(2); const r = [[size(id), marks()]];
      for (const k of [1, 2, 3]) { upTo(team, type, k); await t.skip(2); await t.frame(); r.push([size(id), marks()]); }
      out[type] = r;
      if (type === 'SOLDIER') { // he goes on walking in his new kit
        D.stance(team, 'advance'); const at = new Set(); for (let i = 0; i < 12; i++) { await t.skip(5); const e = t.bone(id, 'FootL') , h = t.hull(id); if (e && h) at.add(Math.round((t.at(e)[0] - t.at(h)[0]) * 4)); } D.stance(team, 'hold'); out.steps = at.size;
      }
    }
    return out;
  }`),
  panel: async t => {
    const D = __ewDebug, out = {}, $ = s => document.querySelector(s), card = type => $('[data-unit=' + type + '][data-team=WEST]'), lv = () => ({ ...__ewDebug.upgrades().WEST });
    await t.clear(); D.stock(); D.setMoney('WEST', 1000); D.stance('WEST', 'hold');
    $('[data-testid=shop-WEST-upgrade]').click(); await t.until(() => $('[data-testid=shop-WEST-upgrade]').getAttribute('aria-pressed') === 'true', 4000);
    await t.until(() => !card('TANK').disabled, 4000); card('TANK').click(); await t.until(() => lv().TANK, 4000);
    out.click = lv(); out.paid = 1000 - D.purse().WEST; out.came = t.men('WEST').length;
    D.setMoney('WEST', 0); out.poor = !!await t.until(() => card('MAMMOTH').disabled, 4000);
    D.setMoney('WEST', 2000); $('[data-testid=shop-WEST-buy]').click(); await t.until(() => $('[data-testid=shop-WEST-buy]').getAttribute('aria-pressed') === 'true', 4000); await t.until(() => !card('JEEP').disabled, 4000);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '!', code: 'Digit1', shiftKey: true, bubbles: true })); await t.until(() => Object.keys(lv()).length > 1, 4000);
    out.key = lv(); out.still = t.men('WEST').length;
    card('JEEP').click(); await t.until(() => t.men('WEST', 'JEEP').length, 4000); out.buys = t.men('WEST', 'JEEP').length; out.after = lv();
    return out;
  },
  shop: part(`async (team, s, foe) => {
    const out = { odd: [] }, kinds = [...document.querySelectorAll('[data-unit][data-team=' + team + ']')].map(e => e.dataset.unit), cash = () => D.purse()[team];
    await t.clear(); D.stock(); out.kinds = kinds.length;
    for (const type of kinds) {
      const cost = Math.min(400, D.unitConfig(type).cost);
      for (let i = 0; i < 4; i++) {
        const price = Math.round((40 + 0.5 * cost) * [1, 1.4, 1.8, 1.8][i] / 5) * 5;
        D.setMoney(team, price - 10); D.upgrade(team, type); D.fastForward(1); if (level(team, type) !== i) out.odd.push(type + ' without the money');
        D.setMoney(team, 3000); D.upgrade(team, type); D.fastForward(1); const paid = Math.round(3000 - cash());
        if (level(team, type) !== Math.min(3, i + 1)) out.odd.push(type + ' is at ' + level(team, type) + ' after step ' + (i + 1));
        if (Math.abs(paid - (i < 3 ? price : 0)) > 3) out.odd.push(type + ' step ' + (i + 1) + ' cost ' + paid + ', not ' + price);
      }
      if (level(foe, type)) out.odd.push(foe + ' got the ' + type);
    }
    D.stock(); return out;
  }`),
  wire: async () => {
    const ok = (team, type, me = 'EAST') => __ewDebug.peerMayIssue({ kind: 'upgrade', team, type }, me);
    return { fine: ok('EAST', 'TANK'), bad: [ok('WEST', 'TANK'), ok('EAST', 'CASTLE'), ok('EAST', 'toString'), ok('EAST', undefined), ok('EAST', 3)] };
  },
  march: async () => {
    const M = __ewMarch, had = localStorage.getItem('ewv-march'), m = M.goTo(M.enlist(M.newMarch(8), 'guard'), 0);
    const won = M.fought(m, { won: true, line: 9, cash: 0, army: m.army, gear: { TANK: 2 }, kills: 1, sec: 9 });
    const load = gear => { M.saveMarch({ ...won, gear }); return !!M.loadMarch(); };
    const out = { kept: won.gear, next: M.battleOf({ ...m, gear: won.gear }).gear, loads: load({ TANK: 2 }), old: load(undefined), nonsense: [{ TANK: 9 }, { CASTLE: 1 }, { TANK: 1.5 }, 7].map(load) };
    if (had === null) localStorage.removeItem('ewv-march'); else localStorage.setItem('ewv-march', had);
    return out;
  },
};

const near = (a, b, by = 0.02) => Math.abs(a - b) < by;
// Mortar and gun crews are so slow that making room for others counts for more than their own pace
const FASTER = { SOLDIER: 1.1, FLAMETHROWER: 1.25, MEDIC: 1.25, ENGINEER: 1.25, JEEP: 1.15, TRANSPORT: 1.25, TANK: 1.12, APC: 1.12, HELICOPTER: 1.1 };
const JUDGES = {
  foot: louder, hulls: louder,
  rounds: (out, check) => sides(out, (team, f) => { for (const [type, [hit, wait]] of Object.entries(f)) check(near(hit, 1.25) && near(wait, 0.8, 0.05), `${team}'s ${type}: ${hit} times the damage, ${wait} of the wait`); }),
  legs: (out, check) => sides(out, (team, f) => {
    for (const [type, k] of Object.entries(FASTER)) check(near(f[type], k, type === 'MEDIC' ? 0.08 : 0.04), `${team}'s ${type} goes ${f[type]} times as fast, not ${k}`);
    for (const k of ['MEDIC', 'ENGINEER']) check(near(f[k + 'hands'], 1.4, 0.12), `${team}'s ${k} does ${f[k + 'hands']} times as much, not 1.4`);
  }),
  works: (out, check) => sides(out, (team, f) => {
    check(f.mine > 1.4 && f.mine < 2, `${team}'s mine does ${f.mine} times the damage`);
    const [[n0, h0, now], [n2, h2]] = f.steel;
    check(n0 === 3 && n2 === 4 && near(h2 / h0, 1.3) && near(now, 1.3), `${team}'s obstacles: ${JSON.stringify(f.steel)}`);
    const [[b0, m0], [b1, m1]] = f.bunker;
    check(near(b0 / m0, 1) && near(b1 / m1, 1) && near(m1 / m0, 1.3), `${team}'s bunker: ${JSON.stringify(f.bunker)}`);
    check(f.fresh[0] === false && f.fresh[1] === true, `${team}, out of the lorry with full pouches: ${f.fresh}`);
  }),
  air: (out, check) => sides(out, (team, f) => {
    check(near(f.SMOKE[0], 1.2) && near(f.SMOKE[1], 1.5625), `${team}'s smoke: ${f.SMOKE}`);
    check(near(f.SATELLITE[0], 1.2) && near(f.SATELLITE[1], 1.3), `${team}'s beam: ${f.SATELLITE}`);
    for (const k of ['AIRSTRIKE', 'MISSILE_STRIKE', 'CRUISE', 'GUNSHIP', 'SATELLITE']) check(k === 'AIRSTRIKE' || k === 'SATELLITE' ? f[k + 'hit'] > 1.15 && f[k + 'hit'] < 2 : near(f[k + 'hit'], 1.2), `${team}'s ${k} does ${f[k + 'hit']} times the damage`);
    check(near(f.planes, 1.6), `${team}'s bomber takes ${f.planes} times as much`);
    for (const k of ['AIRSTRIKE', 'CRUISE']) check(near(f[k + 'clock'], 0.75, 0.03), `${team}'s Air Command after ${k}: ${f[k + 'clock']} of the time`);
    check(f.mercy[0] === 0 && near(f.mercy[1], 0.5), `${team}'s own tank under its own bomb: ${f.mercy}`);
  }),
  there: (out, check) => sides(out, (team, f) => {
    check(f.tanks.every(r => near(r, 1.3)) && near(f.late, 1.3), `${team}'s tanks: ${f.tanks} there, ${f.late} later`);
    check(near(f.wounded, 0.5) && near(f.whole, 1), `${team}: the wounded one is at ${f.wounded}, the new one at ${f.whole}`);
    check(f.jeep === 1 && f.foe === 1 && f.grades.join() === '1,1,0,0', `${team}: jeep ${f.jeep}, enemy ${f.foe}, levels ${f.grades}`);
    check(f.aboard && near(f.rider, 1.3), `${team}'s man in the lorry: aboard ${f.aboard}, ${f.rider}`);
  }),
  house: (f, check) => check(f.inside > 0 && f.out.length > 0 && f.out.every(r => near(r, 1.3)), `whoever was in the house: ${JSON.stringify(f)}`),
  seen: (out, check) => sides(out, (team, f) => {
    for (const [type, r] of Object.entries(f)) if (type !== 'steps') {
      check(r.map(x => x[1]).join() === '0,1,2,3', `${team}'s ${type}: marks at its feet ${r.map(x => x[1])}`);
      check(r.every((x, i) => !i || x[0] > r[i - 1][0]), `${team}'s ${type} looks the same: ${r.map(x => x[0])} corners`);
    }
    check(f.steps > 3, `${team}'s man in new kit has his foot in ${f.steps} places`);
  }),
  panel: (f, check) => {
    check(f.click.TANK === 1 && Object.keys(f.click).length === 1 && f.paid > 50 && f.came === 0, `a click in the shop: ${JSON.stringify(f)}`);
    check(f.poor, 'without money the card can still be clicked');
    check(Object.values(f.key).reduce((a, b) => a + b, 0) === 2 && f.still === 0, `Shift and 1: ${JSON.stringify(f.key)}, ${f.still} units came`);
    check(f.buys === 1 && !f.after.JEEP, `back to buying: ${f.buys} jeeps, ${JSON.stringify(f.after)}`);
  },
  shop: (out, check) => sides(out, (team, f) => check(f.kinds > 28 && !f.odd.length, `${team}, ${f.kinds} cards: ${f.odd.slice(0, 6).join('; ')}`)),
  wire: (f, check) => check(f.fine === true && f.bad.every(x => x === false), `over the wire: ${JSON.stringify(f)}`),
  march: (f, check) => check(f.kept?.TANK === 2 && f.next?.TANK === 2 && f.loads && f.old && f.nonsense.every(x => !x), `the march: ${JSON.stringify(f)}`),
};

/** Two computers, the same battle twice, and once as the harnesses play it */
const computer = async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [];
  const play = async query => {
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(() => localStorage.setItem('ewv-fx', 'low'));
    await p.goto(BASE + '?spectate&map=DESERT&seed=5&speed=1' + query, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForFunction('window.__ewDebug?.roster', { timeout: 60000 });
    const r = await p.evaluate(async () => { const D = __ewDebug; window.requestAnimationFrame = () => 0; /* no ticks but ours, and all stop at the same one */ let s = D.fastForward(0); while (s.tick < 9000 && !s.decided) { s = D.fastForward(Math.min(200, 9000 - s.tick)); await new Promise(r => setTimeout(r, 0)); } return { tick: s.tick, ups: D.upgrades(), field: D.roster().map(u => [u.type, Math.round(u.x * 100), Math.round(u.health * 100)].join()).join(' ') }; });
    await p.close();
    return r;
  };
  try {
    const a = await play('&upgrades'), c = await play('&upgrades'), none = await play(''), west = await play('&upgrades=WEST'), n = u => Object.values(u).reduce((x, y) => x + y, 0);
    const got = [n(a.ups.WEST), n(a.ups.EAST)];
    if (!got.every(x => x > 0)) fails.push('steps the computers bought: ' + got);
    if (JSON.stringify(a) !== JSON.stringify(c)) fails.push('the same battle went another way');
    if (n(none.ups.WEST) + n(none.ups.EAST)) fails.push("they upgrade in the harnesses' baseline");
    if (!n(west.ups.WEST) || n(west.ups.EAST)) fails.push('only the West was to: ' + JSON.stringify(west.ups));
    if (errors.length) fails.push('page errors: ' + errors.join(' | '));
    console.log(JSON.stringify({ computer: a.ups, ticks: [a.tick, c.tick] }));
    if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exitCode = 1; } else console.log('OK');
  } catch (e) { console.log('FAIL in computer:', e.message); process.exitCode = 1; } finally { await b.close(); }
};

(async () => {
  const only = process.argv.slice(2).filter(a => !a.startsWith('--')), { house, ...rest } = PARTS, want = o => !only.length || only.some(k => k in o);
  if (want(rest)) await field(rest, JUDGES);
  if (want({ house })) await field({ house }, JUDGES); // on ground that still has its houses
  if (want({ computer })) await computer();
})();
