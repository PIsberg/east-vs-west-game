/**
 * Online 1v1, end to end over the loopback transport: two tabs host/join a
 * room, auto-ready, and play a real lockstep match.
 *
 * What this proves that smoke22 (two independent sims, same seed) cannot:
 *   1. The lobby handshake works (hello/welcome/lobby/ready/start) and both
 *      tabs boot engines from the SAME host-generated config+seed.
 *   2. Commands actually cross the wire: each side spawns through the real
 *      input route (__ewDebug.spawnNet), and the unit must appear in the
 *      OTHER tab's sim.
 *   3. The lockstep gate paces both sims together and the checksum exchange
 *      stays clean (no desync overlay, matching checkpoint hashes).
 *   4. A backgrounded tab keeps simulating via the hidden-tab driver — in a
 *      single browser only one page is foreground, so the whole test would
 *      deadlock if that driver broke.
 *
 *      The host also drives a unit by hand: the guest's sim must see the same
 *      driver, and every wheel and trigger movement must land on the same tick.
 *   5. A modified client cannot command the other side or crash it: forged and
 *      malformed commands sent by the guest are dropped before the host's sim, and the sim itself sets prices and
 *      placement, so a unit cannot be had free or delivered to the enemy edge.
 *   6. The end sounds right on both machines: a fanfare for the winner, a
 *      lament for the loser (who used to get the fanfare as well).
 *
 * Loopback = BroadcastChannel, so both pages MUST share one browser process;
 * the throttling-disable flags keep the background page's timers honest.
 */
const puppeteer = require('puppeteer-core');
const HOME = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

const CODE = 'EW-TEST';
const BASE = HOME + `?loop&netcode=${CODE}&netauto`;

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: [
      '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
    ],
  });

  const errors = [];
  // DIVERGENT saved prefs on purpose — the first real cross-machine match
  // desynced because the guest's canvas briefly mounted with the guest's OWN
  // saved map/mode (mount-captured refs never healed), and the guest's saved
  // cpuLevel hid its spawn panels. Identical prefs would mask both bugs.
  const PREFS = {
    host: { playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'COUNTRYSIDE' },
    join: { playerSide: 'EAST', cpuLevel: 'normal', gameMode: 'flags', mapType: 'WINTER' },
  };
  const mkPage = async (role) => {
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(`${role}: ${String(e).slice(0, 200)}`));
    await p.evaluateOnNewDocument((prefs, asym) => {
      localStorage.setItem('ewv-asym', asym);
      // Every pitch anything is set to, as in smoke53
      window.__tones = [];
      const P = AudioParam.prototype, value = Object.getOwnPropertyDescriptor(P, 'value'), at = P.setValueAtTime;
      Object.defineProperty(P, 'value', { ...value, set(v) { __tones.push(v); value.set.call(this, v); } });
      P.setValueAtTime = function (v, t) { __tones.push(v); return at.call(this, v, t); };
      // Real matches go through PeerJS's binarypack, which turns an undefined
      // field into null; BroadcastChannel would keep it. Do the same here, or
      // this test passes while every purchase is lost over the internet.
      const nullify = (v) => v === undefined ? null : Array.isArray(v) ? v.map(nullify)
        : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, nullify(x)])) : v;
      const post = BroadcastChannel.prototype.postMessage;
      BroadcastChannel.prototype.postMessage = function (m) { return post.call(this, nullify(m)); };
      localStorage.setItem('ewv-fx', 'high');
      localStorage.setItem('ewv-music', '0');
      localStorage.setItem('ewv-hint-troopctl', '1');
      localStorage.setItem('ewv-prefs', JSON.stringify(prefs));
    }, PREFS[role], role === 'join' ? '1' : '0');
    await p.goto(`${BASE}&netrole=${role}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    return p;
  };

  // Host first (it must be listening before the guest knocks)
  const host = await mkPage('host');
  await new Promise(r => setTimeout(r, 800));
  const guest = await mkPage('join');

  // Handshake -> auto-ready -> match boot on both pages
  const t0 = Date.now();
  for (const [name, p] of [['host', host], ['guest', guest]]) {
    // Timer polling: the default polls on rAF, which the background tab never
    // gets, and the engine now ticks only once the match has started.
    await p.waitForFunction('!!window.__ewDebug', { timeout: 60000, polling: 200 })
      .catch(() => { throw new Error(`${name} never reached the battle (lobby handshake failed)`); });
  }
  console.log(`match booted on both tabs in ${Date.now() - t0}ms`);

  // The guest commands EAST and must have ITS spawn panel visible — a stale
  // single-player cpuLevel pref used to hide BOTH panels on the guest.
  const guestButtons = await guest.evaluate(() =>
    Array.from(document.querySelectorAll('button')).filter(x => ['SOLDIER', 'TANK', 'SNIPER'].includes(x.dataset.unit)).length);
  if (guestButtons === 0) { console.error('FAIL\n - guest has no spawn buttons (stale cpuLevel pref hid its panel)'); process.exit(1); }

  // The host plays Classic, so the guest's own Asymmetric setting must not take
  // the satellite and the cruise missile off its panel.
  const classicOnly = await guest.evaluate(() => ['SATELLITE', 'CRUISE'].filter(t => document.querySelector(`button[data-unit="${t}"]`)));

  // Headless lockstep rates swing wildly with machine load (2-40 ticks/s),
  // so poll for tick milestones instead of sleeping fixed amounts. Both tabs
  // advancing past a milestone also proves the timer-backstop driver — only
  // one tab is foreground.
  const tickOf = (p) => p.evaluate(() => window.__ewDebug.tickCount);
  const bothPast = async (target, deadlineMs) => {
    const end = Date.now() + deadlineMs;
    while (Date.now() < end) {
      const [a, b2] = [await tickOf(host), await tickOf(guest)];
      if (a >= target && b2 >= target) return true;
      await new Promise(r => setTimeout(r, 1000));
    }
    return false;
  };
  const advanced = await bothPast(60, 60000);
  const ticksA1 = await tickOf(host), ticksB1 = await tickOf(guest);
  console.log(`ticks after warmup: host ${ticksA1} guest ${ticksB1}`);

  // Cross-spawn through the real net input route (host=WEST, guest=EAST)
  const hostSpawn = await host.evaluate(() => window.__ewDebug.spawnNet('TANK'));
  const guestSpawn = await guest.evaluate(() => window.__ewDebug.spawnNet('SOLDIER'));
  // ...and once through the button a player presses
  await guest.evaluate(() => document.querySelector('button[data-unit="SNIPER"]').click());
  // The host climbs into its tank (as soon as the purchase is on the field),
  // drives off and keeps the trigger down
  await host.waitForFunction(() => window.__ewDebug.unitList.some(u => u.team === 'WEST' && u.type === 'TANK'), { timeout: 60000, polling: 200 });
  await host.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f', bubbles: true })));
  await host.waitForFunction(() => !!window.__ewDebug.helm.WEST.id && document.querySelector('[data-testid="driver-seat"]'), { timeout: 60000, polling: 200 });
  await host.bringToFront(); // the seat reads its keys once a frame
  await host.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true }));
    document.querySelector('[data-testid="driver-seat"]').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0, bubbles: true }));
  });
  const driving = await guest.waitForFunction(() => { const h = window.__ewDebug.helm.WEST; return h.id && h.mx > 90 && h.fire && h; }, { timeout: 60000, polling: 200 }).then(h => h.jsonValue(), () => null);
  // Run until both sims cross at least two 150-tick checksum checkpoints
  const deepEnough = await bothPast(320, 120000);
  const ticksA2 = await tickOf(host), ticksB2 = await tickOf(guest);
  console.log(`ticks at collection: host ${ticksA2} guest ${ticksB2}`);

  const armies = async (p) => p.evaluate(() => ({
    west: (window.__ewDebug.unitList ?? []).filter(u => u.team === 'WEST').map(u => u.type),
    east: (window.__ewDebug.unitList ?? []).filter(u => u.team === 'EAST').map(u => u.type),
    seed: window.__ewDebug.simSeed,
    checksums: window.__ewDebug.checksums,
    desync: !!document.querySelector('[data-testid="desync-overlay"]'),
  }));
  const A = await armies(host);
  const B = await armies(guest);

  // A modified client: the guest (EAST) sends orders for the host's side, and
  // malformed ones for its own. The host must run none of them.
  const before = await host.evaluate(() => ({ n: window.__ewDebug.unitList.filter(u => u.team === 'WEST').length, money: window.__ewDebug.money.WEST }));
  const forged = await guest.evaluate(() => {
    const s = window.__ewNet.scheduler, step = s.sentThrough + 1;
    window.__ewNet.transport.send({ v: 1, type: 'cmds', step, commands: [
      { kind: 'spawn', team: 'WEST', type: 'JEEP', cost: 900 },
      { kind: 'stance', team: 'WEST', stance: 'retreat' },
      { kind: 'order', team: 'WEST', ids: window.__ewDebug.unitList.filter(u => u.team === 'WEST').map(u => u.id), ability: 'sell' },
      { kind: 'spawn', team: 'EAST', type: 'constructor' },
      { kind: 'spawn', team: 'EAST', type: ['NAPALM'] },
      { kind: 'spawn', team: 'EAST', type: 'TANK', lane: '__proto__' },
      { kind: 'order', team: 'EAST', ids: [{}], ability: 'nonsense' },
      { kind: 'card', team: 'EAST', stage: 0, index: 'length' },
      null,
    ] });
    // Well-formed, but no shop sells it: a tank delivered to West's doorstep,
    // and the canister an airstrike drops
    window.__ewNet.transport.send({ v: 1, type: 'cmds', step: step + 1, commands: [
      { kind: 'spawn', team: 'EAST', type: 'TANK', absolutePos: { x: 40, y: 250 } },
      { kind: 'spawn', team: 'EAST', type: 'NAPALM', absolutePos: { x: 40, y: 250 } },
    ] });
    return { step, tick: (step + 3) * s.stepTicks };
  });
  const played = await bothPast(forged.tick + 150, 120000);
  const after = await host.evaluate((step) => ({
    n: window.__ewDebug.unitList.filter(u => u.team === 'WEST').length, money: window.__ewDebug.money.WEST,
    jeep: window.__ewDebug.unitList.some(u => u.type === 'JEEP'),
    smuggled: window.__ewDebug.unitList.filter(u => u.team === 'EAST' && ['TANK', 'NAPALM'].includes(u.type)).map(u => u.type),
    took: window.__ewNet.scheduler.trace.filter(t => t.startsWith(`rx:s${step}n`)),
    desync: !!document.querySelector('[data-testid="desync-overlay"]'),
  }), forged.step);

  // West wins. Each page in front in turn: sound needs a hand on the mouse first
  const heard = {};
  for (const [name, p] of [['host', host], ['guest', guest]]) {
    await p.bringToFront();
    await p.mouse.click(400, 300);
    await p.evaluate(() => { __tones.length = 0; __ewDebug.winTeam('WEST'); });
    await p.waitForSelector('[data-testid=end-screen]', { timeout: 60000 });
    await new Promise(r => setTimeout(r, 400));
    heard[name] = await p.evaluate(() => ({ fanfare: __tones.some(v => Math.abs(v - 1046.5) < 1), lament: __tones.some(v => Math.abs(v - 261.63) < 1) }));
  }
  await b.close();

  const common = Object.keys(A.checksums).filter(t => t in B.checksums).map(Number).sort((x, y) => x - y);
  const mismatched = common.filter(t => A.checksums[t] !== B.checksums[t]);

  console.log(`seeds            : ${A.seed} / ${B.seed}`);
  console.log(`host sees        : W[${A.west.join(',')}] E[${A.east.join(',')}]`);
  console.log(`guest sees       : W[${B.west.join(',')}] E[${B.east.join(',')}]`);
  console.log(`the end          : ${JSON.stringify(heard)}`);
  console.log(`checkpoints      : ${common.length} common, ${mismatched.length} mismatched`);

  const fail = [];
  if (!advanced) fail.push(`sims never both reached tick 60 (host ${ticksA1}, guest ${ticksB1}) — lockstep gate stuck or a tab is not ticking`);
  if (!deepEnough) fail.push(`sims never both reached tick 320 (host ${ticksA2}, guest ${ticksB2})`);
  if (classicOnly.length !== 2) fail.push(`in a Classic match the guest is offered only [${classicOnly}] of SAT LASER and CRUISE: its own menu setting decided`);
  if (A.seed !== B.seed) fail.push(`seeds differ (${A.seed} vs ${B.seed}) — start config did not carry the host seed`);
  if (!hostSpawn || !guestSpawn) fail.push('spawnNet hook refused a spawn');
  if (!A.east.includes('SOLDIER')) fail.push("guest's SOLDIER never appeared in the HOST sim — guest->host commands not crossing");
  if (!A.east.includes('SNIPER') || !B.east.includes('SNIPER')) fail.push(`the guest bought a SNIPER with the button: host sees ${A.east}, guest sees ${B.east}`);
  if (!B.west.includes('TANK')) fail.push("host's TANK never appeared in the GUEST sim — host->guest commands not crossing");
  if (!driving) fail.push("the guest never saw the host at the wheel, driving and firing");
  if (common.length < 2) fail.push(`only ${common.length} common checkpoints — sims barely ran`);
  if (mismatched.length) fail.push(`DESYNC: checkpoint hashes differ at tick ${mismatched[0]}`);
  if (A.desync || B.desync) fail.push('desync overlay is showing');
  if (!played) fail.push('the match stopped after the guest sent forged commands');
  if (after.jeep || after.n < before.n || after.money < before.money) fail.push(`the guest commanded the host's side: ${JSON.stringify({ before, after })}`);
  if (after.smuggled.length) fail.push(`the guest fielded what it cannot buy: ${after.smuggled}`);
  if (after.took.length) fail.push(`the host accepted forged commands: ${after.took}`);
  if (after.desync) fail.push('forged commands desynced the match');
  if (!heard.host.fanfare || heard.host.lament || heard.guest.fanfare || !heard.guest.lament) fail.push(`West won, so the host hears the fanfare and the guest the lament: ${JSON.stringify(heard)}`);
  if (errors.length) fail.push(`page errors: ${errors.slice(0, 3).join(' | ')}`);

  if (fail.length) { console.error('FAIL\n - ' + fail.join('\n - ')); process.exit(1); }
  console.log('PASS');
})();
