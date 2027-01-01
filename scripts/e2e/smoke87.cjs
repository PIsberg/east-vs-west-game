/**
 * The Mammoth (UnitType.MAMMOTH): two guns for the ground, a launcher for the sky. What
 * each part would have to see to fail:
 *   - guns: the same barrel fires every time, or the round does not come out of the one
 *     that kicks.
 *   - sky: a helicopter takes the guns off the tank in front of them, or the launcher turns
 *     with the turret instead of toward the helicopter. Or it comes through: that is what
 *     the thing costs so much for.
 *   - planes: one Mammoth under the line of flight does not bring down a good part of the
 *     planes that carry strikes, or as many as an anti-air gun does.
 *   - shop: no card for it, another price than the rules have, more or fewer than one for it.
 *   - across: it is worth no more than a rifleman at the far edge.
 *   - wreck: it dies like a jeep: no hulk, or one of another size or make.
 */
const field = require('./field.cjs');
const both = async f => ({ WEST: await f('WEST', 1, 'EAST'), EAST: await f('EAST', -1, 'WEST') });
const sides = (out, f) => Object.entries(out).forEach(([team, o]) => f(team, o));
const pre = `const both = ${both}; __ewDebug.flatten(); __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');`;
const part = f => `async t => { ${pre} return both(${f}); }`;

field({
  guns: part(`async (team, s, foe) => {
    __ewDebug.spawn(team, 'MAMMOTH', 400 - s * 100, 300); __ewDebug.spawn(foe, 'TRANSPORT', 400 + s * 30, 300);
    const u = t.men(team, 'MAMMOTH')[0], b = n => t.bone(u.id, n), fired = [], off = [];
    await t.until(() => b('Barrel1'), 9000);
    const rest = [b('Barrel0').position.x, b('Barrel1').position.x];
    for (let i = 0; i < 40 && fired.length < 6; i++) {
      // On to the tick before the next shot without drawing what lies between, then three after it
      const cd = () => t.men(team, 'MAMMOTH')[0].cooldown;
      __ewDebug.hurt(foe, 1); __ewDebug.hurt(team, 1); await t.skip(Math.max(1, cd() - 1));
      let n = 0; while (cd() < 20 && n++ < 90) __ewDebug.fastForward(1);
      await t.skip(3);
      const back = [0, 1].map(k => rest[k] - b('Barrel' + k).position.x);
      fired.push(back[0] > back[1] ? 0 : 1); off.push(+Math.max(...back).toFixed(1));
    }
    await t.clear();
    return { fired, off };
  }`),
  sky: part(`async (team, s, foe) => {
    const f = { guns: [], pod: [], kills: 0, missiles: 0, low: 99 }, x = 400 - s * 150, heal = () => { __ewDebug.hurt(team, 1); __ewDebug.hurt(foe, 1); };
    __ewDebug.spawn(team, 'MAMMOTH', x, 320); __ewDebug.spawn(foe, 'TRANSPORT', x + s * 130, 320);
    const u = t.men(team, 'MAMMOTH')[0], b = n => t.bone(u.id, n);
    await t.until(() => b('Pod'), 9000); await t.skip(60);
    const way = n => { t.at(b(n)); const m = b(n).matrixWorld.elements; return Math.atan2(m[2], m[0]); };
    // The first one is kept alive until one has seen who looks where
    __ewDebug.spawn(foe, 'HELICOPTER', x + s * 100, 200);
    for (let i = 0; i < 22; i++) {
      // Every other picture is of a missile on its way: three ticks after it left
      const inn = t.men(team, 'MAMMOTH')[0].podIn, n = i % 2 && inn > 0 ? inn + 3 : 7;
      for (let k = 0; k < n; k++) { heal(); __ewDebug.fastForward(1); }
      await t.frame(); await t.frame();
      __ewScene.traverse(o => { if (o.name === 'missile' && Math.hypot(o.position.x - x, o.position.z - 320) < 130 && Math.cos(o.rotation.y) * s > 0) { f.missiles++; f.low = Math.min(f.low, o.position.y); } });
      const h = t.men(foe, 'HELICOPTER')[0];
      if (i > 12 && h) { f.pod.push(Math.cos(way('Pod') - Math.atan2(h.y - 320, h.x - x))); f.guns.push(Math.cos(way('Turret')) * s); }
    }
    for (let k = 0; k < 3; k++) {
      __ewDebug.kill(foe); __ewDebug.fastForward(200); __ewDebug.spawn(foe, 'HELICOPTER', x + s * 100, 200);
      for (let i = 0; i < 90 && t.men(foe).length; i++) { __ewDebug.hurt(team, 1); __ewDebug.fastForward(4); }
      if (!t.men(foe).length) f.kills++;
    }
    const mean = a => a.length ? +(a.reduce((n, v) => n + v, 0) / a.length).toFixed(2) : null;
    f.pod = mean(f.pod); f.guns = +Math.min(...f.guns).toFixed(2); f.low = Math.round(f.low);
    await t.clear();
    return f;
  }`),
  planes: part(`async (team, s, foe) => {
    const f = {};
    for (const type of ['ANTI_AIR', 'MAMMOTH']) {
      f[type] = 0;
      for (let k = 0; k < 12; k++) {
        __ewDebug.spawn(team, type, 400, 200); __ewDebug.fastForward(2);
        __ewDebug.spawn(foe, 'AIRSTRIKE', 400 - s * 380, 420);
        let gone = false, x = null;
        for (let i = 0; i < 60; i++) { __ewDebug.fastForward(4); const p = __ewDebug.planes()[0]; if (p) x = p.x; else if (x !== null) { gone = Math.abs(x - 400) < 620; break; } }
        if (gone) f[type]++;
        __ewDebug.kill(team); __ewDebug.fastForward(1500);
      }
    }
    await t.clear();
    return f;
  }`),
  shop: async t => {
    const card = document.querySelector('[data-unit=MAMMOTH][data-team=WEST]');
    if (!card) return null;
    __ewDebug.stance('WEST', 'hold'); __ewDebug.setMoney('WEST', 300); await t.wait(600);
    const price = Number(/\$(\d+)/.exec(card.getAttribute('aria-label'))[1]), had = __ewDebug.money.WEST; card.click();
    await t.until(() => t.men('WEST', 'MAMMOTH').length, 5000);
    await t.wait(400);
    return { price, rules: __ewDebug.unitConfig('MAMMOTH').cost, had, left: __ewDebug.money.WEST, got: t.men('WEST').length, pictured: !!card.querySelector('[data-picture=MAMMOTH]') };
  },
  across: part(`async (team, s) => {
    const f = {};
    for (const type of ['JEEP', 'MAMMOTH']) { // next to one another: late in a battle everybody counts three times
      __ewDebug.setScore(team, 0); __ewDebug.stance(team, 'advance'); __ewDebug.spawn(team, type, 400 + s * 385, 300);
      for (let i = 0; i < 80 && t.men(team).length; i++) __ewDebug.fastForward(10);
      await t.skip(6); await t.wait(300);
      f[type] = __ewDebug.score[team]; __ewDebug.setScore(team, 0);
    }
    await t.clear();
    return f;
  }`),
  wreck: part(`async (team, s) => {
    __ewDebug.flatten(); __ewDebug.spawn(team, 'MAMMOTH', 400, 300); await t.skip(20); __ewDebug.kill(team); await t.skip(10); await t.wait(400);
    const w = __ewDebug.wrecks.find(w => w.of === 'MAMMOTH'); let hulk = 0;
    __ewScene.traverse(o => { if (o.name === 'Machine' && o.visible) { o.geometry.computeBoundingBox(); const g = o.geometry.boundingBox; if (g.max.x - g.min.x > 60) hulk++; } });
    return { of: w?.of, hulk };
  }`),
}, {
  guns: (out, check) => sides(out, (team, g) => {
    check(g.fired.length === 6 && g.fired.every((k, i) => !i || k !== g.fired[i - 1]), `${team}'s barrels do not take turns: ${g.fired}`);
    check(g.off.every(v => v > 1.5), `${team}'s barrels do not come back from the shot: ${g.off}`);
  }),
  sky: (out, check) => sides(out, (team, f) => {
    check(f.kills === 3, `${team}'s Mammoth brings down ${f.kills} of 3 helicopters`);
    check(f.guns > 0.97, `${team}'s guns follow the helicopter instead of the lorry before them: ${f.guns}`);
    check(f.pod > 0.75, `${team}'s launcher does not look at the helicopter: ${f.pod}`);
    check(f.missiles > 0 && f.low > 18, `${team}'s missiles leave it ${f.low} above the ground (${f.missiles} seen), not from the roof`);
  }),
  planes: (out, check) => sides(out, (team, f) => {
    check(f.MAMMOTH >= 4, `one Mammoth of ${team} under their way brings down ${f.MAMMOTH} of 12 planes`);
    check(f.ANTI_AIR >= f.MAMMOTH, `${team}: an anti-air gun gets ${f.ANTI_AIR} planes of 12, a Mammoth ${f.MAMMOTH}`);
  }),
  shop: (f, check) => {
    check(f, 'the shop has no card for it'); if (!f) return;
    check(f.price === f.rules && f.pictured, `the card says $${f.price}, the rules $${f.rules}, picture: ${f.pictured}`);
    check(f.got === 1 && Math.abs(f.had - f.left - f.rules) < 15, `$${f.had} became $${f.left} and ${f.got} of them`);
  },
  across: (out, check) => sides(out, (team, f) => check(f.JEEP > 0 && f.MAMMOTH === 6 * f.JEEP, `${team} gets ${f.MAMMOTH} points for a Mammoth at the far edge and ${f.JEEP} for a jeep`)),
  wreck: (out, check) => sides(out, (team, f) => check(f.of === 'MAMMOTH' && f.hulk > 0, `${team}'s Mammoth leaves ${f.of ?? 'nothing'} behind, ${f.hulk} hulks of its size drawn`)),
});
