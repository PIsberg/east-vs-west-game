/**
 * The rocket launcher (UnitType.ROCKET_LAUNCHER). One is meant to see the rockets fly.
 * What each part would have to see to fail:
 *   - salvo: all six at once or none, rockets one cannot see or that fly level, a rack that
 *     is as full after the salvo as before, or one that stays empty for good. Or they come
 *     down somewhere else than where the enemy is.
 *   - near: it fires at somebody who stands right in front of it, or lets him come.
 *   - halt: on its way forward it drives on while it fires.
 *   - crowd: men who stand together are no worse off than men who stand apart, or it fires
 *     at one by himself because he is nearer.
 *   - drop: paratroopers still on their way down are in reach. The first version took the
 *     last round that was fired for its own rocket, and the battle stopped with an error.
 *   - wheel: a driver's salvo goes to the nearest enemy and not to where he aims.
 */
const field = require('./field.cjs');
const both = async f => ({ WEST: await f('WEST', 1, 'EAST'), EAST: await f('EAST', -1, 'WEST') });
const sides = (out, f) => Object.entries(out).forEach(([team, o]) => f(team, o));
const pre = `const both = ${both}; __ewDebug.flatten(); __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
  const rockets = () => { const l = []; __ewScene.traverse(o => { if (o.name === 'missile' && o.parent) l.push([o.position.x, o.position.y, o.position.z]); }); return l; };
  const racked = id => [0, 1, 2, 3, 4, 5].filter(i => t.bone(id, 'R' + i).scale.x > 0.5).length;
  const fires = async team => { for (let i = 0; i < 200; i++) { if (t.men(team, 'ROCKET_LAUNCHER')[0]?.cooldown > 500) return true; __ewDebug.fastForward(1); } return false; };`;
const part = f => `async t => { ${pre} return both(${f}); }`;

field({
  salvo: part(`async (team, s, foe) => {
    const x = 400 - s * 150, f = { inAir: 0, high: 0, racks: [], starts: [], hits: [] };
    __ewDebug.spawn(team, 'ROCKET_LAUNCHER', x, 300); __ewDebug.spawn(foe, 'TRANSPORT', 400 + s * 110, 300);
    const u = t.men(team, 'ROCKET_LAUNCHER')[0];
    await t.until(() => t.bone(u.id, 'R5'), 9000); await t.skip(1);
    f.racks.push(racked(u.id));
    const old = __ewDebug.blasts().map(b => b.id); // what blew up before is none of its doing
    f.fired = await fires(team);
    for (let i = 0; i < 60; i++) {
      __ewDebug.hurt(foe, 1); await t.skip(3);
      const now = rockets(); f.inAir = Math.max(f.inAir, now.length);
      for (const r of now) { f.high = Math.max(f.high, r[1]); if (Math.abs(r[0] - x) < 24) f.starts.push(Math.round(r[1])); }
      const n = racked(u.id); if (n !== f.racks.at(-1)) f.racks.push(n);
      f.hits.push(...__ewDebug.blasts().filter(b => !old.includes(b.id) && !f.hits.some(h => h[2] === b.id)).map(b => [Math.round(Math.hypot(b.x - 400 - s * 110, b.y - 300)), b.r, b.id]));
      if (i > 20 && !now.length) break;
    }
    f.empty = racked(u.id);
    f.ready = t.men(team, 'ROCKET_LAUNCHER')[0].cooldown;
    await t.skip(f.ready * 0.66); f.half = racked(u.id);
    f.hits = f.hits.map(h => h[0]); f.high = Math.round(f.high); f.starts = [Math.min(...f.starts), Math.max(...f.starts)];
    await t.clear();
    return f;
  }`),
  near: part(`async (team, s, foe) => {
    const x = 400 - s * 100;
    __ewDebug.stance(team, 'advance');
    __ewDebug.spawn(team, 'ROCKET_LAUNCHER', x, 300); __ewDebug.spawn(foe, 'TRANSPORT', x + s * 70, 300);
    let cooldown = 0;
    for (let i = 0; i < 40; i++) { __ewDebug.hurt(team, 1); await __ewDebug.fastForward(2); cooldown = Math.max(cooldown, t.men(team, 'ROCKET_LAUNCHER')[0].cooldown); }
    const back = Math.round((x - t.men(team, 'ROCKET_LAUNCHER')[0].x) * s);
    __ewDebug.stance(team, 'hold'); await t.clear();
    return { cooldown, back };
  }`),
  halt: part(`async (team, s, foe) => {
    const x = 400 - s * 230, at = () => t.men(team, 'ROCKET_LAUNCHER')[0];
    __ewDebug.stance(team, 'advance');
    __ewDebug.spawn(team, 'ROCKET_LAUNCHER', x, 300); __ewDebug.fastForward(60);
    const went = Math.round((at().x - x) * s);
    __ewDebug.spawn(foe, 'TRANSPORT', at().x + s * 250, 300);
    const fired = await fires(team), from = at().x;
    __ewDebug.fastForward(80);
    const on = Math.round(Math.abs(at().x - from));
    __ewDebug.stance(team, 'hold'); await t.clear();
    return { went, fired, on };
  }`),
  crowd: part(`async (team, s, foe) => {
    const lost = async gap => {
      let n = 0;
      for (let k = 0; k < 12; k++) {
        for (let i = 0; i < 4; i++) __ewDebug.spawn(foe, 'FLAMETHROWER', 400 + s * 100 + (i % 2) * gap * s, 300 - gap / 2 + (i >> 1) * gap);
        __ewDebug.spawn(team, 'ROCKET_LAUNCHER', 400 - s * 150, 300);
        const had = t.men(foe).reduce((a, u) => a + u.health, 0);
        await fires(team); __ewDebug.fastForward(210);
        n += had - t.men(foe).reduce((a, u) => a + Math.max(0, u.health), 0);
        await t.clear();
      }
      return Math.round(n / 12);
    };
    __ewDebug.fastForward(260); // the salvo of the part before this one has to come down first
    // Somebody by himself close by, and a knot of men behind him
    for (let i = 0; i < 4; i++) __ewDebug.spawn(foe, 'ENGINEER', 400 + s * 90 + (i % 2) * 14 * s, 340 + (i >> 1) * 14);
    __ewDebug.spawn(foe, 'ENGINEER', 400, 230); __ewDebug.spawn(team, 'ROCKET_LAUNCHER', 400 - s * 150, 300);
    const old = __ewDebug.blasts().map(b => b.id), knot = []; // men without a gun: they stay where they are
    await fires(team);
    const men = t.men(foe), one = men.find(u => u.y < 280), four = men.filter(u => u !== one), x = four.reduce((a, u) => a + u.x, 0) / 4, y = four.reduce((a, u) => a + u.y, 0) / 4;
    for (let i = 0; i < 60; i++) { __ewDebug.hurt(foe, 1); __ewDebug.fastForward(4); knot.push(...__ewDebug.blasts().filter(b => !old.includes(b.id) && !knot.some(h => h[1] === b.id)).map(b => [Math.round(Math.hypot(b.x - x, b.y - y)), b.id])); }
    await t.clear();
    return { together: await lost(14), apart: await lost(90), knot: knot.map(h => h[0]) };
  }`),
  drop: part(`async (team, s, foe) => {
    __ewDebug.spawn(team, 'ROCKET_LAUNCHER', 400 - s * 150, 300); __ewDebug.spawn(foe, 'AIRBORNE', 400 + s * 90, 300);
    let seen = 0;
    for (let i = 0; i < 90; i++) { __ewDebug.fastForward(4); seen = Math.max(seen, t.men(foe).length); }
    await t.clear();
    return { seen };
  }`),
  wheel: async t => {
    const both = null; __ewDebug.flatten(); __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    __ewDebug.spawn('WEST', 'ROCKET_LAUNCHER', 200, 300);
    const u = t.men('WEST')[0]; __ewDebug.clickUnit(u.id); await t.wait(400);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', bubbles: true }));
    const sat = await t.until(() => __ewDebug.helm.WEST?.id === u.id, 6000);
    __ewDebug.spawn('EAST', 'TRANSPORT', 380, 150); __ewDebug.fastForward(200); // somebody to be tempted by. Left alone it would fire at him
    const old = __ewDebug.blasts().map(b => b.id);
    __ewDebug.steer('WEST', { mx: 0, my: 0, aim: 0, reach: 240, fire: true });
    const hits = [];
    for (let i = 0; i < 70 && hits.length < 6; i++) { __ewDebug.hurt('EAST', 1); await t.skip(4); hits.push(...__ewDebug.blasts().filter(b => !old.includes(b.id) && !hits.some(h => h[1] === b.id)).map(b => [Math.round(Math.hypot(b.x - 440, b.y - 300)), b.id])); }
    return { sat: !!sat, hits: hits.slice(0, 6).map(h => h[0]) };
  },
}, {
  salvo: (out, check) => sides(out, (team, f) => {
    check(f.fired && f.inAir >= 4, `${team}: ${f.inAir} rockets in the air at once, one sees no salvo`);
    check(f.racks.slice(0, 7).join() === '6,5,4,3,2,1,0', `${team}'s rack does not empty one by one: ${f.racks}`);
    check(f.high > 70, `${team}'s rockets get ${f.high} high, they do not go over anything`);
    check(f.starts[0] >= 20, `${team}'s rockets come out of the ground: ${f.starts}`);
    check(f.hits.length === 6 && Math.max(...f.hits) < 34, `${team}'s rockets come down ${f.hits} beside the target`);
    check(f.empty === 0 && f.half > 0 && f.half < 6, `${team}'s rack does not fill again by and by: ${f.empty}, then ${f.half}`);
  }),
  near: (out, check) => sides(out, (team, f) => {
    check(f.cooldown === 0, `${team} fires rockets at somebody 70 px away`);
    check(f.back > 20, `${team}'s launcher lets him come: ${f.back} px back`);
  }),
  halt: (out, check) => sides(out, (team, f) => check(f.went > 15 && f.fired && f.on < 3, `${team}'s launcher went ${f.went} px, then ${f.on} px while it fired`)),
  crowd: (out, check) => sides(out, (team, f) => {
    check(f.together > f.apart * 1.3, `${team}: a salvo costs four men together ${f.together} health, four men apart ${f.apart}`);
    check(f.knot.length === 6 && f.knot.every(d => d < 70), `${team}'s rockets come down ${f.knot} from the knot of men, not on it`);
  }),
  drop: (out, check) => sides(out, (team, f) => check(f.seen > 2, `${f.seen} paratroopers came down before ${team}'s launcher`)),
  wheel: (f, check) => check(f.sat && f.hits.length === 6 && f.hits.every(d => d < 34), `a driver's rockets come down ${f.hits} from where he aimed`),
});
