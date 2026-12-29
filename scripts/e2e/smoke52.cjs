/**
 * The bosses (bosses.ts): the Leviathan on the ground, the Zeppelin over it.
 *
 * What each assertion would have to see to fail:
 *   - A boss that somebody can buy, or drive.
 *   - One that arrives without a headline and a health bar.
 *   - A Leviathan whose back is no thinner than its bow, that leaves standing
 *     what it drives over, or that does not lose its weapons stage by stage.
 *   - A Zeppelin that riflemen shoot down, or anti-air does not, or whose bombs
 *     fall on nobody.
 *   - A boss that dies without a second blast, a wreck and the bounty, or whose
 *     blast spares the side that brought it down.
 *   - One that crosses the line and scores nothing.
 *   - The airship card that sends none, or a full one.
 *   - The same seed giving two different battles.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const open = async (map = 'COUNTRYSIDE', cards = '0') => {
    const ctx = await b.createBrowserContext(), p = await ctx.newPage();
    p.on('pageerror', e => errors.push(map + ': ' + String(e).slice(0, 200)));
    await p.setViewport({ width: 1100, height: 700 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument((m, cards) => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': cards, 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: m }) })) localStorage.setItem(k, v); }, map, cards);
    await p.goto(BASE + '?seed=7', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewDebug.bosses, { timeout: 60000 });
    await p.evaluate(() => {
      __ewDebug.flatten();
      window.put = (team, type, x, y) => { const had = new Set(__ewDebug.roster().map(u => u.id)); __ewDebug.spawn(team, type, x, y); return __ewDebug.roster().find(u => !had.has(u.id))?.id; };
      window.who = id => __ewDebug.roster().find(u => u.id === id);
      window.go = n => __ewDebug.fastForward(n);
      window.boss = () => __ewDebug.bosses().up[0];
      window.clear = () => { __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(260); };
    });
    return { p, done: () => ctx.close() };
  };

  { // The Leviathan
    const { p, done } = await open();
    await p.evaluate(() => put('EAST', 'LEVIATHAN', 700, 260));
    const bar = await p.waitForSelector('[data-testid=boss-bar]', { timeout: 15000 }).then(e => e.evaluate(n => [n.dataset.team, n.textContent])).catch(() => null);
    check(bar?.[0] === 'EAST' && /leviathan\s*\d+%/i.test(bar[1]), `health bar: ${JSON.stringify(bar)}`);
    check(await p.evaluate(() => /leviathan/i.test(__ewDebug.callout?.title ?? '')), 'no headline for the Leviathan');
    const shop = await p.evaluate(() => [...document.querySelectorAll('[data-unit]')].map(n => n.dataset.unit));
    check(shop.length > 10 && !shop.includes('LEVIATHAN') && !shop.includes('ZEPPELIN') && !shop.includes('MOLE') && !shop.includes('WALKER'), `bosses for sale: ${shop}`);

    out.plates = await p.evaluate(() => {
      const shot = dx => { // three tanks, all on one side of it, and what they do in five seconds
        clear();
        put('EAST', 'LEVIATHAN', 420, 260); go(3);
        const full = boss().hp;
        for (let i = 0; i < 3; i++) put('WEST', 'TANK', 420 + dx, 230 + i * 30);
        __ewDebug.stance('WEST', 'hold');
        go(330);
        return Math.round(full - (boss()?.hp ?? 0));
      };
      return { bow: shot(-110), stern: shot(110) };
    });
    check(out.plates.bow > 0 && out.plates.stern > out.plates.bow * 1.4, `plates: ${JSON.stringify(out.plates)}`);

    out.crush = await p.evaluate(() => {
      clear(); __ewDebug.stance('WEST', 'hold');
      put('EAST', 'LEVIATHAN', 500, 260); go(2);
      const man = put('WEST', 'ENGINEER', 485, 262), jeep = put('WEST', 'JEEP', 478, 255);
      const j = who(jeep)?.health; go(20);
      return { man: who(man)?.health ?? 0, jeep: [j, Math.round(who(jeep)?.health ?? 0)] };
    });
    check(out.crush.man === 0 && out.crush.jeep[1] < out.crush.jeep[0] * 0.6, `under its tracks: ${JSON.stringify(out.crush)}`);

    out.stages = await p.evaluate(() => {
      const fire = frac => { // what it does to a row of tanks in eight seconds, whole or damaged
        clear(); __ewDebug.stance('WEST', 'hold');
        put('EAST', 'LEVIATHAN', 560, 260); go(2);
        if (frac < 1) __ewDebug.hurt('EAST', frac);
        go(2);
        const x0 = boss().x, stage = boss().stage, men = [180, 220, 260, 300, 340].map(y => put('WEST', 'TRANSPORT', 455, y)); // unarmed: only its own guns count
        const h = men.map(i => who(i)?.health ?? 0); go(120);
        return { stage, done: Math.round(men.reduce((s, i, k) => s + Math.max(0, h[k] - (who(i)?.health ?? 0)), 0)), dx: Math.round(x0 - (boss()?.x ?? x0)) };
      };
      return [fire(1), fire(0.6), fire(0.3)];
    });
    check(out.stages.map(s => s.stage).join() === '0,1,2', `stages: ${JSON.stringify(out.stages)}`);
    check(out.stages[0].done > out.stages[2].done * 1.3, `on fire it hits as hard as whole: ${JSON.stringify(out.stages)}`);
    check(out.stages[2].dx > out.stages[0].dx, `burning, it should run: ${JSON.stringify(out.stages)}`);

    out.death = await p.evaluate(() => {
      clear(); __ewDebug.stance('WEST', 'hold');
      put('EAST', 'LEVIATHAN', 430, 260); go(2); __ewDebug.hurt('EAST', 0.002);
      const cash = go(0).money.WEST, tank = put('WEST', 'TANK', 330, 260); let n = 0;
      let before = cash; while (boss() && n++ < 300) { before = go(0).money.WEST; go(1); }
      const dying = __ewDebug.bosses().throes.length, paid = Math.round(go(0).money.WEST - before), mine = put('WEST', 'SOLDIER', 440, 300), own = put('EAST', 'SOLDIER', 450, 215), far = put('WEST', 'MEDIC', 150, 400);
      go(155);
      return { dying, paid, mine: who(mine)?.health ?? 0, own: who(own)?.health ?? 0, far: who(far)?.health ?? 0, left: __ewDebug.bosses().throes.length, tank: !!who(tank) };
    });
    // `wrecks` is from the last UI tick, which is seconds ago on a loaded machine
    out.death.wreck = await p.waitForFunction(() => __ewDebug.wrecks.filter(w => w.of === 'LEVIATHAN').length, { timeout: 20000 }).then(h => h.jsonValue()).catch(() => 0);
    check(out.death.dying === 1 && out.death.left === 0 && out.death.wreck >= 1, `its death: ${JSON.stringify(out.death)}`);
    check(out.death.paid === 400, `the bounty was ${out.death.paid}`);
    check(out.death.mine === 0 && out.death.own === 0 && out.death.far > 0, `the last blast: ${JSON.stringify(out.death)}`);

    out.line = await p.evaluate(() => { clear(); const s = go(0).score.EAST; put('EAST', 'LEVIATHAN', 30, 260); go(400); return [go(0).score.EAST - s, __ewDebug.bosses().up.length]; });
    check(out.line[0] >= 25 && out.line[1] === 0, `through the line: ${out.line}`);
    await done();
  }
  { // The Zeppelin
    const { p, done } = await open('DESERT');
    out.zep = await p.evaluate(() => {
      const under = (type, n) => {
        clear(); __ewDebug.stance('WEST', 'hold');
        put('EAST', 'ZEPPELIN', 520, 260); go(2);
        const h = boss().hp, ids = Array.from({ length: n }, (_, i) => put('WEST', type, 400 + (i % 3) * 14, 200 + i * 16)), full = ids.reduce((s, i) => s + (who(i)?.health ?? 0), 0);
        go(700);
        return { lost: +(1 - (boss()?.hp ?? 0) / h).toFixed(3), hurt: Math.round(full - ids.reduce((s, i) => s + (who(i)?.health ?? 0), 0)), full };
      };
      return { rifles: under('SOLDIER', 8), aa: under('ANTI_AIR', 3) };
    });
    check(out.zep.rifles.lost < 0.12, `eight riflemen took ${out.zep.rifles.lost} of it`);
    check(out.zep.aa.lost > 0.12 && out.zep.aa.lost > out.zep.rifles.lost * 3, `three anti-air guns took ${out.zep.aa.lost} of it`);
    check(out.zep.rifles.hurt > out.zep.rifles.full * 0.25, `its bombs: ${JSON.stringify(out.zep.rifles)}`);
    out.fall = await p.evaluate(() => { clear(); put('EAST', 'ZEPPELIN', 520, 260); go(2); __ewDebug.hurt('EAST', 0.002); for (let i = 0; i < 2; i++) put('WEST', 'ANTI_AIR', 420, 230 + i * 50); let n = 0; while (boss() && n++ < 80) go(5); const d = __ewDebug.bosses().throes.length; go(160); return [d, __ewDebug.bosses().throes.length]; });
    check(out.fall.join() === '1,0', `the airship's fall: ${out.fall}`);
    await done();
  }
  { // The card
    const { p, done } = await open('COUNTRYSIDE', '1');
    out.card = await p.evaluate(() => { __ewDebug.giveCard('WEST', 'airship'); go(5); const z = boss(); return z && { type: z.type, team: z.team, hp: z.hp, x: Math.round(z.x) }; });
    check(out.card?.type === 'ZEPPELIN' && out.card.team === 'WEST' && Math.abs(out.card.hp - 2400) < 40 && out.card.x < 120, `the airship card: ${JSON.stringify(out.card)}`);
    await done();
  }
  { // Same seed, same battle, with both of them in it
    const runs = await Promise.all([0, 1].map(async () => {
      const ctx = await b.createBrowserContext(), p = await ctx.newPage();
      p.on('pageerror', e => errors.push('pair: ' + String(e).slice(0, 200)));
      await p.setViewport({ width: 320, height: 240 });
      await p.setRequestInterception(true);
      p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
      await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-music', '0'); });
      await p.goto(`${BASE}?spectate&speed=1&seed=9&map=ARCHIPELAGO`, { waitUntil: 'load', timeout: 60000 });
      await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewDebug.bosses, { timeout: 60000 });
      const seen = await p.evaluate(async () => {
        let t = __ewDebug.fastForward(0).tick; __ewDebug.fastForward(1200 - t);
        __ewDebug.spawn('EAST', 'LEVIATHAN', 760, 260); __ewDebug.spawn('WEST', 'ZEPPELIN', 40, 240);
        let bombs = 0; while (__ewDebug.fastForward(150).tick < 7000) { bombs += __ewDebug.bosses().up.length + __ewDebug.bosses().throes.length; await new Promise(r => setTimeout(r, 0)); }
        return bombs;
      });
      await new Promise(r => setTimeout(r, 1500));
      const r = await p.evaluate(() => ({ sums: __ewDebug.checksums }));
      await ctx.close();
      return { ...r, seen };
    }));
    const common = Object.keys(runs[0].sums).map(Number).filter(t => t in runs[1].sums).sort((x, y) => x - y), off = common.find(t => runs[0].sums[t] !== runs[1].sums[t]);
    out.same = { checkpoints: common.length, through: common[common.length - 1], seen: runs[0].seen };
    check(runs[0].seen > 5, 'the bosses were gone at once: the comparison proves nothing');
    check(common.length > 20 && off === undefined, `two runs of one seed part at tick ${off} (${common.length} checkpoints)`);
  }

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); });
