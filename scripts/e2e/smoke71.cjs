/**
 * What the machines do with themselves (components/machines.ts): one skinned mesh each,
 * and the joints in it tell what it is doing. Broken before this test or while it was
 * written:
 *   - A tank glided over the field on tracks that ran at one speed or not at all, its gun
 *     never came back from a shot, and with a track off it had both.
 *   - Both sides drove the same one, and both left the same hulk.
 */
const field = require('./field.cjs');

field(async t => {
  const { wait, until, men, hull, bone, at, clear } = t, out = {};
  __ewDebug.flatten(); // nobody up a hill, nobody hidden
  const rest = (id, n) => bone(id, n).position.x;
  // How far it went, and what a wheel of its made of that. Both are read in one go, a frame apart at most
  const rolls = async (team, type, wheel, r) => {
    __ewDebug.stance(team, 'advance');
    __ewDebug.spawn(team, type, team === 'WEST' ? 160 : 640, 300);
    const u = await until(() => men(team, type)[0], 4000), w = await until(() => bone(u?.id, wheel), 9000);
    if (!w) return null;
    const x = () => at(hull(u.id))[0];
    await until(() => Math.abs(x() - (team === 'WEST' ? 160 : 640)) > 8, 9000);
    const a = [x(), w.rotation.z], runs = { up: 0, down: 0 };
    await until(() => { for (const [k, n] of [['up', 'RunR0'], ['down', 'RunR2']]) { const b = bone(u.id, n); if (b && Math.abs(b.position.x) > Math.abs(runs[k])) runs[k] = b.position.x; } return Math.abs(x() - a[0]) > 45; }, 15000);
    return { on: Math.abs(x() - a[0]), wheel: (a[1] - w.rotation.z) * r, up: runs.up, down: runs.down };
  };

  // ── Tank ────────────────────────────────────────────────────────────────
  const tank = out.tank = {};
  tank.west = await rolls('WEST', 'TANK', 'Road2', 2.1); await clear();
  tank.east = await rolls('EAST', 'TANK', 'Road2', 2.45); await clear();
  __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
  __ewDebug.spawn('WEST', 'TANK', 300, 200); __ewDebug.spawn('EAST', 'TANK', 700, 400);
  const W = await until(() => men('WEST')[0], 4000), E = men('EAST')[0];
  await until(() => bone(W.id, 'Barrel') && bone(E.id, 'Barrel'), 9000);
  const count = id => { let n = 0; hull(id).traverse(o => { if (o.name === 'Machine') n = o.geometry.getAttribute('position').count; }); return n; };
  tank.differ = count(W.id) !== count(E.id);
  await wait(500);
  const home = rest(W.id, 'Barrel'), crew = bone(W.id, 'Crew').scale.x;
  __ewDebug.spawn('EAST', 'BUNKER', 420, 200);
  let back = 0, nose = 0;
  await until(() => { back = Math.max(back, home - rest(W.id, 'Barrel')); nose = Math.max(nose, bone(W.id, 'Body').rotation.z); return back > 2 && nose > 0.015; }, 15000);
  tank.back = back; tank.nose = nose;
  tank.crew = [crew, !!await until(() => bone(W.id, 'Crew').scale.x < 0.1, 4000)];
  tank.home = !!await until(() => home - rest(W.id, 'Barrel') < 0.2, 6000);
  const track = () => [bone(W.id, 'RunR2').scale.x, bone(W.id, 'RunL2').scale.x, bone(W.id, 'Shed').scale.x].map(v => +v.toFixed(2)).join();
  tank.whole = track();
  __ewDebug.lame('WEST', 2500);
  tank.off = !!await until(() => track() === '0,1,1', 4000);
  tank.on = !!await until(() => track() === '1,1,0', 12000);
  // Dead: the same machine, its turret off the ring
  const ring = bone(W.id, 'Turret').position.y;
  __ewDebug.kill('WEST'); __ewDebug.kill('EAST');
  tank.hulk = await until(() => { let n = 0; __ewScene.traverse(o => { if (o.name === 'Turret' && o.position.y > ring + 1) n++; }); return n > 1 ? n : 0; }, 9000);
  await clear();
  return out;
}, ({ tank }, check) => {
  const round = (r, who) => {
    check(r && Math.abs(r.wheel - r.on) < r.on * 0.15, `${who} slides: its wheels did not turn as far as it went: ${JSON.stringify(r)}`);
  };
  round(tank.west, "West's tank"); round(tank.east, "East's tank");
  for (const r of [tank.west, tank.east]) check(r && r.down < -0.3 && r.up > 0.3, 'the track does not lie still under it and come forward on top: ' + JSON.stringify(r));
  check(tank.differ, 'both sides drive the same tank');
  check(tank.back > 2 && tank.home, 'the barrel does not come back from a shot and go home: ' + tank.back);
  check(tank.nose > 0.015, 'the shot does not rock the hull: ' + tank.nose);
  check(tank.crew[0] === 1 && tank.crew[1], 'the commander does not look out before the fight and duck in it: ' + tank.crew);
  check(tank.whole === '1,1,0' && tank.off && tank.on, 'a thrown track is not off, on the ground, and back on: ' + [tank.whole, tank.off, tank.on]);
  check(tank.hulk > 1, 'two dead tanks left ' + tank.hulk + ' hulks with the turret off its ring');
});
