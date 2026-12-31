/**
 * What people have built on the field, and what the war does to it. Broken before this test
 * or while it was written:
 *   - A bridge was one flat board. It turned a shade darker when it was hit, and at the end
 *     two black halves hung there; everybody drove over it as over a carpet.
 */
const field = require('./field.cjs');

field({
  bridge: async ({ until, wait, look, snap, skip, men, at, hull, frame, clear }) => {
    const out = {}, all = () => __ewScene.getObjectByName('bridges').userData.bridges;
    await until(() => all().length, 9000);
    out.drawn = [all().length, __ewDebug.bridges.filter(b => !b.natural).length];
    let b = all()[0], skin = b.bits.filter(o => o.p.skin); const t = b.t, home = o => o.mode === 0, wood = async (dx, dz = 0) => { const p = await snap(t.x + dx, t.y + dz, 0, 2.5); return p.filter(c => c[0] > c[2] + 15).length / p.length; };
    for (const o of all()) if (o !== b) o.t.health = 320;

    // Everybody goes up on one side and down on the other, and the planks give under a tank
    out.over = {};
    for (const team of ['WEST', 'EAST']) {
      const s = team === 'WEST' ? 1 : -1, f = out.over[team] = { bank: 0, top: 0, dip: 0, calm: 0 };
      __ewDebug.stance(team, 'advance'); __ewDebug.spawn(team, 'TANK', t.x - s * 75, t.y);
      const u = await until(() => men(team)[0], 9000); await until(() => hull(u.id), 9000);
      f.bank = at(hull(u.id))[1];
      for (let i = 0; i < 90; i++) {
        await skip(4); const x = men(team)[0]?.x; if (x === undefined || (x - t.x) * s > 60) break;
        if (Math.abs(x - t.x) < 8) { f.top = Math.max(f.top, at(hull(u.id))[1]); for (const o of skin) { const d = Math.abs(o.p.at[0] + t.x - x); if (d < 5) f.dip = Math.min(f.dip, o.dip); if (d > 30) f.calm = Math.min(f.calm, o.dip); } }
      }
      await clear();
    }

    // A boat lies under it, not on it
    __ewDebug.stance('WEST', 'hold'); __ewDebug.spawn('WEST', 'GUNBOAT', t.x, t.y);
    const boat = await until(() => men('WEST')[0], 9000); await until(() => hull(boat.id), 9000); await skip(4); out.boat = at(hull(boat.id))[1];
    await clear();

    // Shells take the planks they land beside, and the river takes those along
    await look(t.x, t.y, [0.2, 0.8, 1], 150);
    out.deck = await wood(0);
    const boom = async (x, y) => { const n = __ewDebug.fxStats.fireballs; __ewDebug.plant('barrel', x, y); __ewDebug.ignite(x, y); await until(() => __ewDebug.fxStats.fireballs > n, 9000); await frame(); await frame(); };
    await boom(t.x + 28, t.y - 26); t.health = Math.min(t.health, 210); // what a real shell would have left
    await until(() => skin.some(o => !home(o)), 9000); await wait(200);
    const lost = skin.filter(o => !home(o)), mean = l => l.reduce((n, o) => n + o.p.at[0], 0) / l.length;
    out.hit = { lost: lost.length, of: skin.length, where: mean(lost), all: mean(skin) };
    const afloat = await until(() => lost.filter(o => o.mode === 2).length > lost.length * 0.7 && lost.filter(o => o.mode === 2), 9000) || [];
    const z = afloat.map(o => o.pos.z); await wait(1500); out.drift = Math.min(...afloat.map((o, i) => o.mode === 4 ? 99 : o.pos.z - z[i]));

    // At the end the span goes, and whoever is on it with it
    __ewDebug.stance('WEST', 'hold'); __ewDebug.spawn('WEST', 'TANK', t.x, t.y);
    const v = await until(() => men('WEST')[0], 9000); await until(() => hull(v.id), 9000); await until(() => at(hull(v.id))[1] > 4, 6000); out.stood = at(hull(v.id))[1];
    // West's own missile hurts no man of his, but it takes the deck away
    __ewDebug.fastForward(4000); __ewDebug.weakenBridge(t.y); __ewDebug.spawn('WEST', 'MISSILE_STRIKE', t.x, t.y);
    for (let i = 0; i < 300 && t.state !== 'broken'; i++) { __ewDebug.weakenBridge(t.y); await skip(3); }
    out.fall = [];
    for (let i = 0; i < 25; i++) { await skip(1); out.fall.push(at(hull(v.id))[1]); if (out.fall.at(-1) < 0.3) break; }
    out.fallen = out.fall.at(-1); out.fall = out.fall.length;
    await clear(); await until(() => b.fell > 1.2 && !skin.some(o => o.mode === 1 || o.mode === 2 && Math.abs(o.pos.z) < 14), 15000);
    out.gap = await wood(0, -6); out.left = skin.filter(home).length;
    // Other effects build the scene anew, and what has fallen does not fall a second time
    const switchFx = async () => {
      const old = b; document.querySelector('button[title*="graphics"]').click();
      b = await until(() => __ewScene.getObjectByName('bridges') && all().find(x => x.t === t && x !== old), 15000); skin = b.bits.filter(o => o.p.skin); await wait(1200);
    };
    await switchFx(); out.anew = { flying: b.bits.filter(o => o.mode === 1).length, up: b.span.level };
    await switchFx(); await look(t.x, t.y, [0.2, 0.8, 1], 150);

    // Left alone it mends itself, from the banks to the middle, and is whole at the end
    const order = [];
    for (let i = 0; i < 90 && t.state === 'broken'; i++) { await skip(100); order.push(skin.filter(o => home(o) || o.mode === 5).map(o => Math.abs(o.p.t))); }
    out.mends = { steps: new Set(order.map(l => l.length)).size, inner: Math.min(...order[Math.floor(order.length / 2)]), state: t.state };
    for (let i = 0; i < 90 && t.health < 320; i++) await skip(100);
    await until(() => b.bits.every(home), 20000); await wait(600);
    out.whole = [b.bits.filter(home).length, b.bits.length, await wood(0)];
    __ewDebug.stance('WEST', 'hold'); __ewDebug.spawn('WEST', 'TANK', t.x, t.y);
    const w = await until(() => men('WEST')[0], 9000); await until(() => hull(w.id), 9000); await skip(4); out.again = at(hull(w.id))[1];
    await clear();
    await look();
    return out;
  },
}, {
  bridge: (b, check) => {
    check(b.drawn[0] === b.drawn[1] && b.drawn[0] > 0, `${b.drawn[1]} bridges in the rules, ${b.drawn[0]} in the picture`);
    for (const team of ['WEST', 'EAST']) {
      const f = b.over[team];
      check(f.bank < 0.5 && f.top > 5, `${team}'s tank does not climb the bridge: ${f.bank} on the bank, ${f.top} on top`);
      check(f.dip < -0.2 && f.calm > -0.1, `the planks do not give under ${team}'s tank, or all of them do: ${f.dip}, ${f.calm}`);
    }
    check(b.boat < 1, `a gunboat at a bridge stands ${b.boat} up, on the deck`);
    check(b.hit.lost > 4 && b.hit.lost < b.hit.of * 0.4 && b.hit.where > b.hit.all + 12, `a shell to the right of it does not take the planks there: ${JSON.stringify(b.hit)}`);
    check(b.drift > 2, `the river does not take the planks along: ${b.drift}`);
    check(b.stood > 4 && b.fallen < 0.5 && b.fall > 2, `a tank on a falling bridge does not go down with it: from ${b.stood} to ${b.fallen} in ${b.fall} steps`);
    check(b.deck > 0.8 && b.gap < 0.35 && b.left < b.hit.of * 0.4, `a broken bridge still has a deck: ${b.deck} before, ${b.gap} after, ${b.left} planks`);
    check(b.anew.flying === 0 && b.anew.up === 0, `with other effects a fallen bridge falls once more: ${JSON.stringify(b.anew)}`);
    check(b.again > 5, `a mended bridge does not carry anybody: ${b.again}`);
    check(b.mends.steps > 4 && b.mends.inner > 0.3 && b.mends.state === 'normal', `it is not laid again from the banks: ${JSON.stringify(b.mends)}`);
    check(b.whole[0] === b.whole[1] && b.whole[2] > 0.8, `mended, it is not whole: ${b.whole}`);
  },
}, { map: 'COUNTRYSIDE' });
