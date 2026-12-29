/**
 * Depots (depots.ts): men arrive at the flag you hold.
 *
 * What each assertion would have to see to fail:
 *   - A flag that brings nothing but money: no loads, or no end to them, or as
 *     many deep in their half as at home.
 *   - A squad that starts at the edge although a depot is open, or that costs
 *     something else there; a tank that comes up the road.
 *   - A lane picked in the panel that is ignored.
 *   - A depot that stays open with the enemy beside it, or goes on filling with
 *     the enemy's flag behind it.
 *   - One that a missile or a fire does not set off, or that hurts nobody then.
 *   - A panel that does not say where the next men will arrive, or a Base button
 *     that does nothing. A menu switch that does nothing.
 *   - A computer that never uses its own.
 *   - The same seed giving two different battles.
 *   - A wounded man who does not mend beside an open depot, or does so beside one
 *     that is shut, or a long way off.
 *   - A squad that comes up through a depot at the pace of any other, or keeps
 *     the better pace for good.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const open = async ({ map = 'DESERT', depots = '1' } = {}) => {
    const ctx = await b.createBrowserContext(), p = await ctx.newPage();
    p.on('pageerror', e => errors.push(map + ': ' + String(e).slice(0, 200)));
    await p.setViewport({ width: 1200, height: 760 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument((m, d) => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '0', 'ewv-forces': '0', 'ewv-depots': d, 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: m }) })) localStorage.setItem(k, v); }, map, depots);
    await p.goto(BASE + '?seed=7', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    const sw = await p.evaluate(() => !!document.querySelector('[data-testid=depots-toggle]'));
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
    if (!sw || !await p.evaluate(() => !!__ewDebug.depots)) { console.log('FAIL\nthe engine knows nothing of depots (menu switch: ' + sw + ', no __ewDebug.depots)'); process.exit(1); }
    await p.evaluate(() => {
      window.go = n => __ewDebug.fastForward(n);
      window.put = (team, type, x, y) => { const had = new Set(__ewDebug.roster().map(u => u.id)); __ewDebug.spawn(team, type, x, y); return __ewDebug.roster().find(u => !had.has(u.id))?.id; };
      window.who = id => __ewDebug.roster().find(u => u.id === id);
      window.bare = () => { __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(4); __ewDebug.flatten(); __ewDebug.setWeather('clear', 900); };
      // A purchase through the shop, and where its men turned up
      window.buy = (team, type, o = {}) => { const had = new Set(__ewDebug.roster().map(u => u.id)), cash = go(0).money[team]; __ewDebug.issue({ kind: 'spawn', team, type, ...o }); go(1); const men = __ewDebug.roster().filter(u => !had.has(u.id)); return { n: men.length, x: Math.round(men.reduce((s, u) => s + u.x, 0) / (men.length || 1)), y: Math.round(men.reduce((s, u) => s + u.y, 0) / (men.length || 1)), paid: Math.round(cash - go(0).money[team]) }; };
      window.D = () => __ewDebug.depots();
      // A supply drop lying where men arrive would put a squad of its own beside them
      window.sweep = () => { D().forEach(d => put('WEST', 'MEDIC', d.gx, d.gy)); go(6); __ewDebug.kill('WEST'); go(4); };
    });
    return { p, done: () => ctx.close() };
  };

  {
    const { p, done } = await open();
    out.fill = await p.evaluate(() => {
      bare();
      const none = D().map(d => d.stock);
      __ewDebug.setFlag(0, 'WEST'); __ewDebug.setFlag(1, 'WEST'); __ewDebug.setFlag(2, 'WEST');
      go(5); const fresh = D().map(d => d.stock); go(500); const soon = D().map(d => d.stock); go(4500);
      return { none, fresh, soon, full: D().map(d => d.stock), y: D().map(d => d.y) };
    });
    check(out.fill.none.join() === '0,0,0' && out.fill.fresh.join() === '0,0,0' && out.fill.soon.join() === '1,1,1', `the first load: ${JSON.stringify(out.fill)}`);
    check(out.fill.full[0] > out.fill.full[1] && out.fill.full[1] > out.fill.full[2] && out.fill.full[2] >= 1, `the further from home the less: ${JSON.stringify(out.fill)}`);

    out.buy = await p.evaluate(() => {
      const r = {}; sweep();
      r.any = buy('WEST', 'SOLDIER', { front: true }); r.left = D().map(d => d.stock);
      r.top = buy('WEST', 'SOLDIER', { front: true, lane: 'top' });
      r.mid = buy('WEST', 'JEEP', { front: true, lane: 'mid' });
      r.home = buy('WEST', 'SOLDIER', {});
      r.tank = buy('WEST', 'TANK', { front: true });
      r.stock = D().map(d => d.stock);
      __ewDebug.kill('WEST'); go(4); __ewDebug.setFlag(1, 'EAST'); __ewDebug.setFlag(2, null); go(500); sweep(); /* West's lower post lies behind the centre, seen from the East: it would be cut off */ r.east = buy('EAST', 'SOLDIER', { front: true, lane: 'mid' });
      return r;
    });
    const B = out.buy, full = out.fill.full;
    check(B.any.n === 3 && Math.abs(B.any.x - 490) < 90 && B.any.paid === 25 && B.left[2] === full[2] - 1, `a squad for the front, no lane: ${JSON.stringify(B)}`);
    check(Math.abs(B.top.x - 310) < 90 && B.top.y < 220 && Math.abs(B.mid.x - 400) < 90 && B.mid.n === 1, `by lane: ${JSON.stringify(B)}`);
    check(B.home.x < 60 && B.tank.x < 60, `to the base, and a tank: ${JSON.stringify(B)}`);
    check(B.east.n === 3 && B.east.x > 410 && B.east.x < 490, `East, behind the centre flag on its own side: ${JSON.stringify(B)}`);
    check(B.stock.join() === [full[0] - 1, full[1] - 1, full[2] - 1].join(), `each arrival takes one load: ${JSON.stringify(B.stock)} of ${full}`);

    out.shut = await p.evaluate(() => {
      bare(); [0, 1, 2].forEach(i => __ewDebug.setFlag(i, i ? null : 'WEST')); go(1000);
      __ewDebug.stance('EAST', 'hold'); __ewDebug.stance('WEST', 'hold');
      const before = D()[0].stock; const foe = put('EAST', 'MEDIC', 390, 170); go(3);
      const state = D()[0].state, x = buy('WEST', 'SOLDIER', { front: true }).x;
      __ewDebug.kill('EAST'); go(5);
      return { before, state, x, after: D()[0].state, x2: buy('WEST', 'SOLDIER', { front: true }).x };
    });
    check(out.shut.before >= 1 && out.shut.state === 'shut' && out.shut.x < 60 && out.shut.after === 'open' && Math.abs(out.shut.x2 - 310) < 90, `with an enemy beside it: ${JSON.stringify(out.shut)}`);

    out.care = await p.evaluate(() => {
      bare(); [0, 1, 2].forEach(i => __ewDebug.setFlag(i, i ? null : 'WEST')); go(30); __ewDebug.stance('EAST', 'hold'); __ewDebug.stance('WEST', 'hold');
      const at = D()[0], near = put('WEST', 'TANK', at.gx + 20, at.gy), off = put('WEST', 'TANK', at.gx, at.gy + 160), hp = id => __ewDebug.roster().find(u => u.id === id).health;
      __ewDebug.hurt('WEST', 0.4); go(300); const mended = [hp(near), hp(off)].map(h => Math.round(h - 96));
      put('EAST', 'TRANSPORT', at.x + 90, at.y); go(3); /* unarmed, and not gone with the first shell */ const h = hp(near), state = D()[0].state; go(100); return { mended, state, shut: Math.round(hp(near) - h) };
    });
    check(out.care.mended[0] >= 12 && out.care.mended[1] === 0 && out.care.state === 'shut' && out.care.shut === 0, `the wounded beside it: ${JSON.stringify(out.care)}`);

    out.pace = await p.evaluate(() => {
      const walk = later => {
        bare(); [0, 1, 2].forEach(i => __ewDebug.setFlag(i, i ? null : 'WEST')); go(900); sweep(); __ewDebug.stance('WEST', 'hold');
        const at = D()[0], had = new Set(__ewDebug.roster().map(u => u.id)); buy('WEST', 'SOLDIER', { front: true });
        const came = __ewDebug.roster().filter(u => !had.has(u.id)).map(u => u.id), other = [put('WEST', 'SOLDIER', at.gx, at.gy + 60), put('WEST', 'SOLDIER', at.gx, at.gy + 80)];
        go(later); __ewDebug.stance('WEST', 'advance'); go(20);
        const mean = ids => ids.reduce((s, id) => s + who(id).x, 0) / ids.length, a = mean(came), b = mean(other); go(120);
        return Math.round((mean(came) - a) / (mean(other) - b) * 100) / 100;
      };
      return { fresh: walk(5), stale: walk(800) };
    });
    check(out.pace.fresh > 1.15 && out.pace.fresh < 1.35 && Math.abs(out.pace.stale - 1) < 0.08, `the pace of whoever came up through it, against another man's: ${JSON.stringify(out.pace)}`);

    out.cut = await p.evaluate(() => {
      bare(); __ewDebug.setFlag(0, 'EAST'); __ewDebug.setFlag(1, 'WEST'); __ewDebug.setFlag(2, null); go(1500);
      const cut = [D()[1].stock, D()[1].state]; __ewDebug.setFlag(0, 'WEST'); go(900);
      return { cut, back: [D()[1].stock, D()[1].state] };
    });
    check(out.cut.cut[1] === 'cut' && out.cut.cut[0] === 0 && out.cut.back[1] === 'open' && out.cut.back[0] >= 1, `with their flag behind it: ${JSON.stringify(out.cut)}`);

    out.blow = await p.evaluate(() => {
      const r = {};
      const stage = () => { bare(); [0, 1, 2].forEach(i => __ewDebug.setFlag(i, i ? null : 'WEST')); __ewDebug.stance('WEST', 'hold'); go(2600); const d = D()[0]; const man = put('WEST', 'MEDIC', d.gx + 16, d.gy + 10); go(2); return { d, man, h: who(man).health }; };
      let s = stage(); r.stock = s.d.stock;
      __ewDebug.spawn('EAST', 'MISSILE_STRIKE', s.d.gx, s.d.gy); let n = 0; while (D()[0].stock > 0 && n++ < 200) go(5);
      r.missile = [D()[0].stock, D()[0].state, who(s.man)?.health ?? 0, s.h]; r.shop = buy('WEST', 'SOLDIER', { front: true }).x;
      s = stage(); __ewDebug.wind(0, 0); __ewDebug.plant('tree', s.d.gx - 16, s.d.gy); __ewDebug.ignite(s.d.gx - 16, s.d.gy); n = 0; while (D()[0].stock > 0 && n++ < 200) go(5);
      r.fire = [D()[0].stock, D()[0].state]; r.man = [s.h, who(s.man)?.health ?? 0];
      return r;
    });
    check(out.blow.stock >= 4 && out.blow.missile[0] === 0 && out.blow.missile[1] === 'blown' && out.blow.missile[2] < out.blow.missile[3] && out.blow.shop < 60, `hit by a missile: ${JSON.stringify(out.blow)}`);
    check(out.blow.fire.join() === '0,blown' && out.blow.man[1] < out.blow.man[0] - 15, `beside a burning tree: ${JSON.stringify(out.blow)}`);

    // What the player sees and presses
    await p.evaluate(() => { bare(); [0, 1, 2].forEach(i => __ewDebug.setFlag(i, i === 1 ? 'WEST' : null)); go(900); });
    const said = await p.waitForFunction(() => { const t = document.querySelector('[data-testid="arrive-WEST-front"]')?.textContent ?? ''; return /mid/i.test(t) && t; }, { timeout: 30000 }).then(h => h.jsonValue()).catch(() => null);
    const press = async want => {
      await p.evaluate(w => document.querySelector('[data-testid="arrive-WEST-' + w + '"]').click(), want);
      await p.waitForFunction(w => document.querySelector('[data-testid="arrive-WEST-' + w + '"]').getAttribute('aria-pressed') === 'true', { timeout: 20000 }, want);
      await p.evaluate(() => { __ewDebug.kill('WEST'); go(3); });
      await p.evaluate(() => document.querySelector('[data-unit="SOLDIER"][data-team="WEST"]').click());
      return p.waitForFunction(() => { const m = __ewDebug.roster().filter(u => u.team === 'WEST'); return m.length && Math.round(m[0].x); }, { timeout: 30000 }).then(h => h.jsonValue()).catch(() => null);
    };
    out.panel = { said, base: await press('base'), front: await press('front') };
    check(out.panel.said && out.panel.base < 120 && out.panel.front > 280, `the panel: ${JSON.stringify(out.panel)}`);
    out.wire = await p.evaluate(() => [undefined, true, false, 'x', 1].map(front => __ewDebug.peerMayIssue({ kind: 'spawn', team: 'WEST', type: 'SOLDIER', front }, 'WEST')));
    check(out.wire.join() === 'true,true,true,false,false', `what a peer may send: ${out.wire}`);
    await done();
  }
  { // Switched off in the menu
    const { p, done } = await open({ depots: '0' });
    out.off = await p.evaluate(() => { bare(); __ewDebug.setFlag(1, 'WEST'); go(1500); return { on: D().length, x: buy('WEST', 'SOLDIER', { front: true }).x, row: !!document.querySelector('[data-testid="arrive-WEST-front"]') }; });
    check(out.off.on === 0 && out.off.x < 60 && !out.off.row, `switched off: ${JSON.stringify(out.off)}`);
    await done();
  }
  { // The computers use theirs, and the same seed gives the same battle
    const runs = await Promise.all([0, 1].map(async () => {
      const ctx = await b.createBrowserContext(), p = await ctx.newPage();
      p.on('pageerror', e => errors.push('pair: ' + String(e).slice(0, 200)));
      await p.setViewport({ width: 320, height: 240 });
      await p.setRequestInterception(true);
      p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
      await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-music', '0'); });
      await p.goto(`${BASE}?spectate&speed=1&seed=9&map=COUNTRYSIDE&depots`, { waitUntil: 'load', timeout: 60000 });
      await p.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
      const used = await p.evaluate(async () => { while (__ewDebug.fastForward(150).tick < 9000 && !__ewDebug.fastForward(0).decided) await new Promise(r => setTimeout(r, 0)); return __ewDebug.depotStats(); });
      await new Promise(r => setTimeout(r, 1500));
      const sums = await p.evaluate(() => ({ ...__ewDebug.checksums }));
      await ctx.close();
      return { sums, used };
    }));
    const common = Object.keys(runs[0].sums).map(Number).filter(t => t in runs[1].sums).sort((x, y) => x - y), off = common.find(t => runs[0].sums[t] !== runs[1].sums[t]);
    out.cpu = { used: runs[0].used, checkpoints: common.length };
    check(runs[0].used.WEST.came + runs[0].used.EAST.came > 8, `arrivals of two computers in two minutes: ${JSON.stringify(runs[0].used)}`);
    check(common.length > 20 && off === undefined, `two runs of one seed part at tick ${off} (${common.length} checkpoints)`);
  }

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); });
