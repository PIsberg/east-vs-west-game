/**
 * The Long March (march.ts, components/March.tsx): a chain of battles with one
 * headquarters, one deck and one army.
 *
 * What each assertion would have to see to fail:
 *   - A road that leads nowhere, an event met twice in one march, a battle whose
 *     waves need air on the Moon, a saved march that is broken and is taken anyway.
 *   - An army that does not walk in, walks in without its ranks, or cards that the
 *     East holds too.
 *   - A headquarters that is whole again in the next battle, or a defeat that is not
 *     the end of the march.
 *   - A lost battle that takes the whole headquarters with it, so that nothing the
 *     column did before counts; one that costs nothing, or blows the building up; a
 *     column that falls back and is not asked for its road again.
 *   - Survivors, whoever sits in a jeep or crossed the far edge left behind; bunkers
 *     that march; money back for a man who is there again in the next battle.
 *   - An oath that binds nobody, one that is forgotten on the way, or a medal for
 *     three of them that is not given.
 *   - A spoil or an answer that does something else than it says, or a page that is
 *     loaded again and has forgotten where the column stood.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const p = await b.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1200, height: 760 });
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await p.evaluateOnNewDocument(() => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low' })) if (!localStorage.getItem(k)) localStorage.setItem(k, v); });
  const click = async sel => (await p.waitForSelector(sel)).evaluate(n => n.click());
  const saved = () => p.evaluate(() => __ewMarch.loadMarch());
  /** Put a march in the drawer and look at the board */
  const board = async make => {
    await p.evaluate(`(() => { const M = __ewMarch; M.saveMarch((${make})(M)); localStorage.setItem('ewv-rematch', 'march'); })()`);
    await p.goto(BASE, { waitUntil: 'load' });
    await p.waitForSelector('[data-testid=march-board]');
  };
  const inBattle = async () => {
    await p.waitForFunction(() => window.__ewDebug?.op?.());
    await p.evaluate(() => { window.go = n => __ewDebug.fastForward(n); window.op = () => __ewDebug.op(); window.west = () => __ewDebug.roster().filter(u => u.team === 'WEST'); go(3); });
  };

  // ── The rules, over many marches ──
  await p.goto(BASE + '?seed=3', { waitUntil: 'load' });
  await p.waitForFunction(() => window.__ewMarch);
  const rules = out.rules = await p.evaluate(() => {
    const M = __ewMarch, bad = [], kinds = {}, NO_AIR = ['HELICOPTER', 'DRONE', 'FLAMETHROWER', 'ZEPPELIN'];
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    for (let seed = 1; seed <= 150; seed++) {
      const r = M.route(seed), events = r.flat().filter(s => s.kind === 'event').map(s => s.event);
      if (r.length !== 8 || !same(r, M.route(seed))) bad.push(seed + ': not the same road twice');
      if (new Set(events).size !== events.length) bad.push(seed + ': an event met twice');
      for (const s of r.flat()) {
        kinds[s.kind] = (kinds[s.kind] ?? 0) + 1;
        if (s.stage < 7 && (!s.to.length || s.to.some(row => !r[s.stage + 1][row]))) bad.push(seed + ': a road into nothing');
        if (s.stage > 0 && !r[s.stage - 1].some(q => q.to.includes(s.row))) bad.push(`${seed}: nobody can reach ${s.stage}/${s.row}`);
      }
      // Walk it to the end, every battle won
      let m = M.enlist(M.newMarch(seed), M.COMPANIES[seed % 3].id), n = 0;
      while (m.phase !== 'over' && n++ < 40) {
        if (m.phase === 'road') { const o = M.openRoads(m); m = M.goTo(m, o[seed % o.length].row); }
        else if (m.phase === 'spoils') { const s = M.spoils(m); if (s.length !== 3 || new Set(s.map(x => x.id ?? x.kind)).size !== 3) bad.push(seed + ': spoils ' + JSON.stringify(s)); m = M.take(m, seed % 3); }
        else if (M.choices(m).length) { const c = M.choices(m), i = c.findIndex(x => !x.can || x.can(m)); if (i < 0) bad.push(seed + ': no answer possible'); m = M.decide(m, i); }
        else {
          const op = M.battleOf(m);
          for (let w = 0; w < op.waves; w++) { const v = op.wave(w); if (!v.send.length || (op.map === 'MOON' && v.send.some(g => NO_AIR.includes(g.type)))) bad.push(`${seed}: wave ${w} on ${op.map}: ${JSON.stringify(v.send)}`); }
          if (op.wave(op.waves)) bad.push(seed + ': a wave after the last');
          m = M.fought(m, { won: true, line: 20, cash: 5000, army: m.army, kills: 1, sec: 60 });
          if (m.cash > 600) bad.push(seed + ': all the money came along');
        }
        if (M.roomOf(m.army) > m.places) bad.push(seed + ': more men than places');
        if (new Set(m.cards).size !== m.cards.length) bad.push(seed + ': a card twice');
      }
      if (!m.won || m.stage !== 7) bad.push(`${seed}: ended at ${m.stage} as ${m.phase}`);
    }
    const junk = [null, 5, { v: 1 }, { ...M.newMarch(4), stage: 9, been: Array(10).fill(0) }, { ...M.newMarch(4), army: [{ type: 'NUKE', kills: 0 }] }, { ...M.newMarch(4), cards: ['no-such-card'] }, { ...M.newMarch(4), oaths: ['no-such-oath'] }]
      .filter(j => { localStorage.setItem('ewv-march', JSON.stringify(j)); return M.loadMarch() !== null; }).length;
    localStorage.removeItem('ewv-march');
    // The best march on when there are too many; concrete stays
    const m = { ...M.enlist(M.newMarch(4), 'guard') }, at = M.goTo(m, M.openRoads(m)[0].row);
    const crowd = [...Array(30).fill(0).map((_, i) => ({ type: 'SOLDIER', kills: i })), { type: 'BUNKER', kills: 50 }];
    const on = M.fought(at, { won: true, line: 30, cash: 0, army: crowd, kills: 0, sec: 0 });
    // What each oath does to the same march
    const under = oaths => {
      const m0 = M.enlist(M.newMarch(4), 'guard', oaths), b0 = M.goTo(m0, 0), op = M.battleOf(b0);
      const won = M.fought(b0, { won: true, line: m0.line - 5, cash: 400, army: crowd, kills: 0, sec: 0 });
      const worth = n => op.wave(n).send.reduce((s, g) => s + (g.n ?? 1) * (g.hp ?? 1), 0);
      return { line: m0.line, cash: won.cash, army: won.army.length, spoils: M.spoils(won).length, whole: M.decide({ ...won, phase: 'stop', stage: 2, been: (() => { const r = M.route(4), row = r[2].findIndex(x => x.kind === 'depot'); return [0, 0, row]; })() }, 0).line, foes: worth(0) + worth(1) + worth(2), pace: op.wave(1).after, floor: op.lineMin };
    };
    const free = under([]), bound = Object.fromEntries(Object.keys(M.OATHS).map(o => [o, under([o])]));
    return { free, bound, bad: bad.slice(0, 8), kinds, junk, kept: on.army.length, worst: Math.min(...on.army.map(v => v.kills)), concrete: on.army.some(v => v.type === 'BUNKER'), line: on.line };
  });
  check(!rules.bad.length, 'the rules: ' + rules.bad.join('; '));
  check(rules.junk === 0, `${rules.junk} broken marches were taken for good`);
  check(rules.kept === 18 && rules.worst === 12 && !rules.concrete && rules.line === 24, `who marches on: ${JSON.stringify(rules)}`);

  const { free, bound } = rules, changes = Object.entries(bound).map(([o, r]) => o + ':' + Object.keys(r).filter(k => r[k] !== free[k]).join('+')).join(' ');
  check(changes === 'hunted:foes hurry:pace walls:line+whole+floor pockets:cash light:army blind:spoils last:floor', `what the oaths change: ${changes}, ${JSON.stringify(rules)}`);
  check(free.whole === 24 && bound.walls.line === 14 && bound.walls.whole === 14 && bound.light.army === 12 && bound.blind.spoils === 2 && bound.pockets.cash === 0 && free.floor === 12 && bound.last.floor === 0 && bound.hunted.foes > free.foes, `the oaths: ${JSON.stringify(bound)}`);

  // ── From the menu into the first battle, under one oath and one thought better of ──
  await click('[data-testid=march-btn]');
  for (const o of ['blind', 'light', 'light']) await click(`[data-oath=${o}]`);
  await click('[data-company=column]');
  check((await p.$$('[data-testid=march-stop][data-open=true]')).length === 3, 'not three roads at the start');
  await click('[data-testid=march-stop][data-open=true]');
  await click('[data-testid=march-go]');
  await inBattle();
  const first = out.first = await p.evaluate(() => ({ west: west().map(u => u.type), column: op().column, tank: __ewDebug.unitList.find(u => u.type === 'TANK'), cards: [__ewDebug.cards.WEST.owned, __ewDebug.cards.EAST.owned], line: op().line }));
  check(first.column.map(v => v.type).sort().join() === 'ENGINEER,JEEP,JEEP,TANK', `who walked in: ${JSON.stringify(first.column)}`);
  check(first.cards[0].join() === 'bailout' && !first.cards[1].length, `cards: ${JSON.stringify(first.cards)}`);
  await p.waitForFunction(() => __ewDebug.unitList.some(u => u.type === 'TANK'));
  const tank = await p.evaluate(() => { const u = __ewDebug.unitList.find(x => x.type === 'TANK'); return [u.veterancy, u.kills]; });
  check(tank[0] === 1 && tank[1] === 3, `the veteran tank has ${tank[0]} stars and ${tank[1]} kills`);

  // Over the far edge is ahead, not away and not paid; a bunker stays; two of the headquarters are lost
  const edge = out.edge = await p.evaluate(() => {
    __ewDebug.kill('WEST'); go(2);
    const purse = go(0).money.WEST;
    __ewDebug.spawn('WEST', 'JEEP', 796, 250); __ewDebug.spawn('WEST', 'BUNKER', 200, 250); __ewDebug.spawn('WEST', 'SNIPER', 60, 300);
    __ewDebug.stance('WEST', 'advance'); go(40);
    const paid = go(0).money.WEST - purse; // the income of 40 ticks, and nothing for the jeep
    __ewDebug.spawn('EAST', 'SOLDIER', 3, 420); __ewDebug.spawn('EAST', 'SOLDIER', 3, 130); go(40);
    return { paid: Math.round(paid), column: op().column.map(v => v.type).sort().join(), line: op().line };
  });
  check(edge.column.includes('JEEP') && edge.column.includes('SNIPER') && !edge.column.includes('BUNKER'), `who marches on: ${edge.column}`);
  check(edge.paid < 15, `$${edge.paid} for a jeep that is there again in the next battle`);
  check(edge.line < 24, 'nobody hurt the headquarters');
  const held = await p.evaluate(() => { for (let i = 0; i < 400 && !go(0).decided; i++) { __ewDebug.kill('EAST'); go(15); } return { over: op().over, line: op().line }; });
  check(held.over?.won, `the first battle: ${JSON.stringify(held)}`);
  await p.waitForSelector('[data-testid=march-result]');
  const after = out.after = await saved();
  check(after.phase === 'spoils' && after.line === held.line && after.army.some(v => v.type === 'JEEP'), `after the battle: ${JSON.stringify(after)}`);
  const label = await p.$eval('[data-testid=end-screen]', n => [...n.querySelectorAll('button')].map(x => x.textContent.trim()).join());
  check(/March on/.test(label), `the way on is called ${label}`);
  await Promise.all([p.waitForNavigation({ waitUntil: 'load' }), p.evaluate(() => [...document.querySelectorAll('[data-testid=end-screen] button')].find(x => /March on/.test(x.textContent)).click())]);

  // ── The board: spoils, and a page loaded again ──
  await p.waitForSelector('[data-testid=march-spoil]');
  const offer = await p.$$eval('[data-testid=march-spoil]', ns => ns.map(n => n.dataset.spoil));
  check(offer.length === 2, `sworn to choose from two, there are ${offer.length}`);
  await click('[data-testid=march-spoil]');
  await p.waitForSelector('[data-testid=march-board][data-phase=road]');
  const took = await saved();
  check(took.cards.length === 2 && took.cards[1] === offer[0], `took ${offer[0]}, holds ${took.cards}`);
  check(took.oaths.join() === 'blind' && await p.$eval('[data-testid=march-oaths]', n => /Slim pickings/.test(n.textContent)), `sworn: ${took.oaths}`);
  await p.goto(BASE, { waitUntil: 'load' });
  const name = await p.$eval('[data-testid=march-btn]', n => n.textContent);
  check(/Continue march, stage 1/i.test(name), `the menu says ${name}`);
  await click('[data-testid=march-btn]');
  check((await p.$$('[data-testid=march-stop][data-open=true]')).length === 2, 'not two roads after the first stage');

  // ── The next battle has what is left, not what there was ──
  await board(`M => { let m = M.enlist(M.newMarch(8), 'guard'); m = M.goTo(m, 0); m = M.fought(m, { won: true, line: 7, cash: 90, army: [{ type: 'SOLDIER', kills: 12 }, { type: 'HELICOPTER', kills: 0 }], gear: { TANK: 2, SOLDIER: 0 }, kills: 9, sec: 60 }); return M.take(m, 0); }`);
  const seen = await p.evaluate(() => ({ line: document.querySelector('[data-testid=march-line]').dataset.line, army: document.querySelector('[data-testid=march-army]').dataset.n, ace: !!document.querySelector('[data-unit-type=SOLDIER][data-rank="3"]'), gear: document.querySelector('[data-testid=march-gear]')?.textContent }));
  check(seen.gear === 'Upgraded: tank ▲▲', `the upgrades on the board: ${seen.gear}`);
  check(seen.line === '7' && seen.army === '2' && seen.ace, `the board: ${JSON.stringify(seen)}`);
  await p.evaluate(() => { const M = __ewMarch, m = M.loadMarch(), i = M.openRoads(m).findIndex(s => M.isBattle(s.kind)); document.querySelectorAll('[data-testid=march-stop][data-open=true]')[i].click(); });
  await click('[data-testid=march-go]');
  await inBattle();
  const second = out.second = await p.evaluate(() => ({ line: op().line, column: op().column.length }));
  check(second.line === 7 && second.column === 2, `the second battle begins with ${JSON.stringify(second)}`);
  // With seven points there is nothing to fall back to
  await p.evaluate(() => { for (let n = 0; n < 60 && !go(0).decided; n++) { for (let k = 0; k < 4; k++) __ewDebug.spawn('EAST', 'TANK', 25, 180 + k * 50); go(60); } });
  await p.waitForSelector('[data-testid=march-result]');
  const fell = out.fell = await p.evaluate(() => ({ phase: __ewMarch.loadMarch().phase, won: __ewMarch.loadMarch().won, log: __ewMarch.loadMarchLog(), ops: localStorage.getItem('ewv-operations') }));
  check(fell.phase === 'over' && fell.won === false && fell.log.tries === 1 && fell.log.best === 1 && !fell.ops, `after the fall: ${JSON.stringify(fell)}`);

  // ── A lost battle is a wound: the largest thing there is gets through, twice ──
  await board(`M => { const m = M.enlist(M.newMarch(8), 'guard'); return M.goTo(m, 0); }`);
  const breach = async () => {
    await click('[data-testid=march-go]');
    await inBattle();
    await p.waitForSelector('[data-testid=op-line-bar]');
    const mark = await p.$('[data-testid=op-falls-back]') !== null;
    const end = await p.evaluate(() => { __ewDebug.spawn('WEST', 'TANK', 90, 300); __ewDebug.spawn('EAST', 'LEVIATHAN', 3, 250); go(120); return { over: op().over, line: op().line }; });
    await p.waitForSelector('[data-testid=march-result]');
    const m = await saved(), said = await p.$eval('[data-testid=march-result]', n => n.textContent);
    return { ...end, mark, said, phase: m.phase, stage: m.stage, left: m.line, foe: m.alarm, tank: m.army.some(v => v.type === 'TANK'), won: m.won, tries: await p.evaluate(() => __ewMarch.loadMarchLog().tries) };
  };
  const once = out.once = await breach();
  check(once.over && !once.over.won && /falls back/.test(once.over.why) && once.line === 12 && once.left === 12 && once.phase === 'road' && once.stage === -1 && once.foe === 0.8 && once.tank && once.mark && once.tries === 1 && /stage 1/.test(once.said) && /Driven back/.test(once.said), `driven back: ${JSON.stringify(once)}`);
  if (once.phase !== 'road') throw new Error(fails.join('; ')); // the march is over, there is no road to go back to
  await Promise.all([p.waitForNavigation({ waitUntil: 'load' }), p.evaluate(() => [...document.querySelectorAll('[data-testid=end-screen] button')].find(x => /road back/.test(x.textContent)).click())]);
  await p.waitForSelector('[data-testid=march-board][data-phase=road]');
  check((await p.$$('[data-testid=march-stop][data-open=true]')).length === 3, 'no three roads after being driven back from the first stage');
  check(/20% weaker/.test(await p.$eval('[data-testid=march-alarm]', n => n.textContent)), 'nobody says that they have bled as well');
  await click('[data-testid=march-stop][data-open=true]');
  const twice = out.twice = await breach();
  check(twice.phase === 'over' && twice.won === false && twice.line === 0 && !twice.mark && twice.tries === 2, `driven back with nothing left to lose: ${JSON.stringify(twice)}`);

  // ── A stop without a battle, by the buttons ──
  await board(`M => { let m = { ...M.enlist(M.newMarch(8), 'guard'), line: 5 }; for (let s = 1; s < 400; s++) { m = { ...m, seed: s }; const r = M.route(s); const row = r[2].findIndex(x => x.kind === 'depot'), b = r[1].findIndex(x => x.to.includes(row)), a = r[0].findIndex(x => x.to.includes(b)); if (row >= 0 && b >= 0 && a >= 0) return { ...m, stage: 2, been: [a, b, row], phase: 'stop' }; } }`);
  await click('[data-testid=march-choice]');
  await p.waitForSelector('[data-testid=march-board][data-phase=road]');
  const depot = await saved();
  check(depot.line === 15 && /roof/.test(await p.$eval('[data-testid=march-said]', n => n.textContent)), `the depot repaired 5 to ${depot.line}`);

  // ── The capital: both bosses are among the waves, and taking it ends the march with a medal ──
  await board(`M => { let m = M.enlist(M.newMarch(8), 'guard', ['hurry', 'walls', 'light']); while (m.stage < 7) { if (m.phase === 'road') m = M.goTo(m, M.openRoads(m)[0].row); else if (m.phase === 'spoils') m = M.take(m, 0); else if (M.choices(m).length) m = M.decide(m, M.choices(m).findIndex(c => !c.can || c.can(m))); else m = M.fought(m, { won: true, line: 20, cash: 0, army: m.army, kills: 1, sec: 60 }); } return m; }`);
  const [told, due] = await p.evaluate(() => { const M = __ewMarch, m = M.loadMarch(); return [document.querySelector('[data-testid=march-ahead]').textContent, [M.bossNames(m, M.stopOf(m)), M.bossesAt(m, M.stopOf(m)).sort().join()]]; });
  check(told.includes(due[0]) && due[1].split(',').length === 2, `the road map on the capital: ${told}, ${due}`);
  await click('[data-testid=march-go]');
  await inBattle();
  const end = out.end = await p.evaluate(() => { const bosses = new Set(); for (let i = 0; i < 900 && !go(0).decided; i++) { for (const x of __ewDebug.bosses().up) if (x.team === 'EAST') bosses.add(x.type); __ewDebug.kill('EAST'); go(15); } return { over: op().over, bosses: [...bosses].sort().join() }; });
  check(end.over?.won && end.bosses === due[1], `the capital: ${JSON.stringify(end)}`);
  await p.waitForSelector('[data-testid=march-result]');
  const home = out.home = await p.evaluate(() => ({ m: __ewMarch.loadMarch(), log: __ewMarch.loadMarchLog(), medals: JSON.parse(localStorage.getItem('ewv-career')).medals }));
  check(home.m.phase === 'over' && home.m.won && home.log.wins === 1 && home.log.best === 8 && home.log.oaths === 3 && home.medals.includes('long-march') && home.medals.includes('oathkeeper'), `home: ${JSON.stringify(home.log)}, medals ${home.medals}`);

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out).slice(0, 3000));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); });
