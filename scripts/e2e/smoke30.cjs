/**
 * War Cards: three times a match both sides are dealt three cards and keep one.
 *
 * What each assertion would have to see to fail:
 *   - Nothing is dealt before a side has made progress; 14 points deals.
 *   - A deal is three different cards per side, on screen, and the same seed
 *     deals the same hands (both lockstep peers must see one table).
 *   - Clicking keeps that card and only that card, and clears the hand; the
 *     other side's hand stays open. A hotkey does the same.
 *   - A deal nobody answers is settled by the next one, not lost.
 *   - Every card changes what it says it changes (checked against the engine,
 *     each with a control where one is cheap).
 *   - The computer drafts for itself and never touches the player's hand.
 *   - With the menu toggle off, no deal opens at all.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const fails = [];
  const check = (ok, msg) => { if (!ok) fails.push(msg); };

  const open = async ({ cpu = 'off', cards = '1' } = {}) => {
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: 1200, height: 760 });
    await p.evaluateOnNewDocument((c, k) => {
      localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low');
      localStorage.setItem('ewv-cards', k);
      localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: c, gameMode: 'points', mapType: 'DESERT', cpuPersona: 'balanced' }));
    }, cpu, cards);
    await p.goto(BASE + '?seed=4242&speed=4', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('DEPLOY FORCES')).click(); });
    await p.waitForFunction(() => window.__ewDebug && window.__ewDebug.music.calls > 2, { timeout: 60000 });
    await p.bringToFront();
    return p;
  };
  const ticks = async (p, n) => {
    const t = await p.evaluate(() => __ewDebug.tickCount);
    await p.waitForFunction((a) => __ewDebug.tickCount >= a, { timeout: 120000, polling: 50 }, t + n);
  };
  const cards = p => p.evaluate(() => __ewDebug.cards);
  const dom = (p, team) => p.evaluate(t => [0, 1, 2].map(i => document.querySelector(`[data-testid="card-${t}-${i}"]`)?.dataset.card ?? null), team);

  // ── Hotseat: dealing and picking ──────────────────────────────────────────
  let p = await open();
  if (!(await cards(p))) { console.log('FAIL\n - the engine has no War Cards'); process.exit(1); }
  await ticks(p, 60);
  const early = await cards(p);
  check(!early.WEST.offer && !early.EAST.offer, 'a deal opened before anyone made progress');
  await p.evaluate(() => __ewDebug.setScore('WEST', 14));
  await p.waitForFunction(() => __ewDebug.cards.WEST.offer, { timeout: 30000 }).catch(() => {});
  await ticks(p, 20);
  const deal = await cards(p);
  for (const t of ['WEST', 'EAST']) {
    const ids = deal[t].offer?.ids ?? [];
    check(ids.length === 3 && new Set(ids).size === 3, `${t} was dealt ${JSON.stringify(ids)}, want three different cards`);
    check(JSON.stringify(await dom(p, t)) === JSON.stringify(ids), `${t}'s hand on screen ${JSON.stringify(await dom(p, t))} is not the deal ${JSON.stringify(ids)}`);
  }
  await p.evaluate(() => document.querySelector('[data-testid="card-WEST-1"]').click());
  // (both halves: `owned` is live, `offer` is from the last UI tick)
  await p.waitForFunction(() => __ewDebug.cards.WEST.owned.length > 0 && !__ewDebug.cards.WEST.offer, { timeout: 20000 }).catch(() => {});
  let c = await cards(p);
  check(JSON.stringify(c.WEST.owned) === JSON.stringify([deal.WEST.offer.ids[1]]) && !c.WEST.offer, `clicking card 2 left West with ${JSON.stringify(c.WEST)}`);
  check(c.EAST.offer && c.EAST.owned.length === 0, 'West\'s pick closed East\'s hand');
  // Hotseat East drafts with U I O
  await p.keyboard.press('KeyO');
  await p.waitForFunction(() => __ewDebug.cards.EAST.owned.length > 0, { timeout: 20000 }).catch(() => {});
  c = await cards(p);
  check(JSON.stringify(c.EAST.owned) === JSON.stringify([deal.EAST.offer.ids[2]]), `hotkey O left East with ${JSON.stringify(c.EAST)}`);

  // Second deal, ignored by both; the third settles it and brings the legends
  await ticks(p, 620);
  await p.evaluate(() => __ewDebug.setScore('WEST', 40));
  await p.waitForFunction(() => __ewDebug.cards.WEST.offer?.stage === 1, { timeout: 60000 }).catch(() => {});
  const second = (await cards(p)).WEST.offer;
  check(second && !second.ids.includes(c.WEST.owned[0]), `second deal repeats an owned card: ${JSON.stringify(second)}`);
  await ticks(p, 620);
  await p.evaluate(() => __ewDebug.setScore('WEST', 64));
  await p.waitForFunction(() => __ewDebug.cards.WEST.offer?.stage === 2, { timeout: 60000 }).catch(() => {});
  c = await cards(p);
  check(c.WEST.owned.length === 2 && c.WEST.owned[1] === second?.ids[0], `an ignored deal should settle on its first card, West has ${JSON.stringify(c.WEST.owned)}`);
  check(new Set(c.WEST.offer?.ids ?? []).size === 3 && c.WEST.offer.ids.every(i => ['colossus', 'fortress', 'steelrain', 'airship', 'mole', 'walker'].includes(i)), `last deal is ${JSON.stringify(c.WEST.offer?.ids)}, want three of the six legends`);
  await p.close();

  // ── What the cards do ─────────────────────────────────────────────────────
  p = await open();
  check(JSON.stringify((await cards(p)).WEST.owned) === '[]', 'a fresh match starts with cards in play');
  const unit = (type, team = 'WEST') => p.evaluate((ty, t) => __ewDebug.unitList.filter(u => u.type === ty && u.team === t), type, team);
  await p.evaluate(() => { __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold'); });

  const m0 = await p.evaluate(() => { const m = __ewDebug.money.WEST; __ewDebug.giveCard('WEST', 'chest'); return m; });
  await ticks(p, 10);
  const m1 = await p.evaluate(() => __ewDebug.money.WEST);
  check(m1 - m0 >= 400 && m1 - m0 < 430, `War Chest paid $${m1 - m0}`);

  // Reactive Armor: the tank on the field and the next one built. East is the control.
  await p.evaluate(() => { __ewDebug.spawn('WEST', 'TANK', 120, 330); __ewDebug.spawn('EAST', 'TANK', 700, 330); });
  await ticks(p, 12);
  const baseHp = (await unit('TANK'))[0].maxHealth;
  await p.evaluate(() => { __ewDebug.giveCard('WEST', 'armor'); __ewDebug.spawn('WEST', 'TANK', 120, 390); });
  await ticks(p, 12);
  const tanks = (await unit('TANK')).map(u => u.maxHealth);
  check(tanks.length === 2 && tanks.every(h => Math.abs(h - baseHp * 1.25) < 1), `Reactive Armor: tanks at ${tanks} max HP, want ${baseHp * 1.25}`);
  check((await unit('TANK', 'EAST'))[0].maxHealth === baseHp, 'Reactive Armor leaked to the other side');

  // ...and a promotion adds to it. Promoting used to reset max HP to the stock
  // figure, so a veteran lost its armor bonus along with its first star.
  // (Medics as targets: riflemen would slip into the nearest house and shoot back.)
  await p.evaluate(() => { for (let i = 0; i < 6; i++) __ewDebug.spawn('EAST', 'MEDIC', 190, 325 + i * 10); }); await ticks(p, 6);
  await p.evaluate(() => __ewDebug.hurt('EAST', 0.05));
  await p.waitForFunction(() => __ewDebug.unitList.some(u => u.type === 'TANK' && u.team === 'WEST' && u.veterancy > 0), { timeout: 90000 }).catch(() => {});
  const vet = (await unit('TANK')).find(u => u.veterancy > 0);
  check(vet && Math.abs(vet.maxHealth - baseHp * 1.25 * (1 + 0.1 * vet.veterancy)) < 2, `a promoted armored tank has ${vet?.maxHealth} max HP, want ${baseHp * 1.25 * (1 + 0.1 * (vet?.veterancy ?? 1))}`);
  await p.evaluate(() => { __ewDebug.kill('EAST', 'MEDIC'); }); await ticks(p, 6);

  // Elite Cadre: only recruits after the card
  await p.evaluate(() => { __ewDebug.spawn('WEST', 'SNIPER', 60, 300); __ewDebug.giveCard('WEST', 'cadre'); __ewDebug.spawn('WEST', 'MEDIC', 60, 360); });
  await ticks(p, 12);
  check((await unit('SNIPER'))[0].veterancy === 0 && (await unit('MEDIC'))[0].veterancy === 1, 'Elite Cadre should star new recruits only');

  // Conscription: buy a squad through the real button, before and after
  const buySquad = async () => {
    const n = (await unit('SOLDIER')).length;
    await p.evaluate(() => document.querySelector('button[data-unit="SOLDIER"]').click());
    await p.waitForFunction(k => __ewDebug.unitList.filter(u => u.type === 'SOLDIER' && u.team === 'WEST').length > k, { timeout: 20000 }, n);
    await ticks(p, 10);
    return (await unit('SOLDIER')).length - n;
  };
  const plain = await buySquad();
  await p.evaluate(() => __ewDebug.giveCard('WEST', 'conscription'));
  const drafted = await buySquad();
  check(plain === 3 && drafted === 4, `a squad is ${plain} men, with Conscription ${drafted}; want 3 and 4`);

  // Bail Out: East loses a jeep without the card, then one with it
  await p.evaluate(() => { __ewDebug.spawn('EAST', 'JEEP', 740, 250); }); await ticks(p, 12);
  await p.evaluate(() => __ewDebug.kill('EAST', 'JEEP')); await ticks(p, 12);
  const crew0 = (await unit('SOLDIER', 'EAST')).length;
  await p.evaluate(() => { __ewDebug.giveCard('EAST', 'bailout'); __ewDebug.spawn('EAST', 'JEEP', 740, 250); }); await ticks(p, 12);
  await p.evaluate(() => __ewDebug.kill('EAST', 'JEEP')); await ticks(p, 12);
  const crew1 = (await unit('SOLDIER', 'EAST')).length;
  check(crew0 === 0 && crew1 === 2, `Bail Out: ${crew0} men without the card, ${crew1} with it; want 0 and 2`);

  // Air Wing: the rearm clock after a launch
  await p.evaluate(() => { __ewDebug.spawn('EAST', 'AIRBORNE', 740, 300); }); await ticks(p, 8);
  const slow = await p.evaluate(() => __ewDebug.airOps.EAST);
  await p.evaluate(() => { __ewDebug.giveCard('WEST', 'airwing'); __ewDebug.spawn('WEST', 'AIRBORNE', 60, 300); }); await ticks(p, 8);
  const quick = await p.evaluate(() => __ewDebug.airOps.WEST);
  check(quick > 0 && quick / slow > 0.5 && quick / slow < 0.68, `Air Wing rearm ${quick} vs ${slow} ticks, want about 0.6x`);

  // War Bonds: West's income against its own a moment before
  const rate = async () => {
    const a = await p.evaluate(() => [__ewDebug.tickCount, __ewDebug.money.WEST]); await ticks(p, 500);
    const z = await p.evaluate(() => [__ewDebug.tickCount, __ewDebug.money.WEST]);
    return (z[1] - a[1]) / (z[0] - a[0]);
  };
  await p.evaluate(() => { __ewDebug.kill('EAST'); __ewDebug.kill('WEST'); }); await ticks(p, 20);
  const r0 = await rate();
  await p.evaluate(() => __ewDebug.giveCard('WEST', 'bonds'));
  const r1 = await rate();
  check(r1 / r0 > 1.12, `War Bonds: income ${r0.toFixed(3)} -> ${r1.toFixed(3)} per tick`);

  // Legends
  await p.evaluate(() => __ewDebug.giveCard('WEST', 'colossus')); await ticks(p, 12);
  const big = (await unit('TANK')).find(u => u.colossus);
  check(big && big.maxHealth > baseHp * 4, `Colossus has ${big?.maxHealth} max HP, an ordinary tank ${baseHp}`);

  // Two volleys (at ~150 and ~1125 ticks): shells scatter, so one can miss
  await p.evaluate(() => { for (let i = 0; i < 5; i++) __ewDebug.spawn('EAST', 'FLAMETHROWER', 740, 250 + i * 12); __ewDebug.giveCard('WEST', 'steelrain'); });
  await ticks(p, 1250);
  const after = await p.evaluate(() => __ewDebug.unitList.filter(u => u.team === 'EAST' && u.type === 'FLAMETHROWER').reduce((n, u) => n + u.health / u.maxHealth, 0));
  check(after < 4, `Steel Rain left East's five men at ${after.toFixed(2)}`);

  // (`flyovers` is a count: the paratroop planes from above must be gone first)
  await p.waitForFunction(() => __ewDebug.flyovers === 0, { timeout: 60000 });
  await p.evaluate(() => { for (let i = 0; i < 3; i++) __ewDebug.spawn('EAST', 'TANK', 700, 260 + i * 30); __ewDebug.giveCard('WEST', 'fortress'); });
  const clockBefore = await p.evaluate(() => __ewDebug.airOps.WEST);
  await p.waitForFunction(() => __ewDebug.flyovers > 0, { timeout: 60000, polling: 50 }).catch(() => {});
  const sortie = await p.evaluate(() => ({ up: __ewDebug.flyovers, clock: __ewDebug.airOps.WEST }));
  check(sortie.up > 0, 'Sky Fortress never flew');
  check(sortie.clock <= clockBefore, 'Sky Fortress used up the player\'s own Air Command clock');
  await p.close();

  // ── Same seed, same table; the computer plays its own hand ────────────────
  p = await open({ cpu: 'normal' });
  await p.evaluate(() => __ewDebug.setScore('WEST', 14));
  await p.waitForFunction(() => __ewDebug.cards.WEST.offer, { timeout: 30000 }).catch(() => {});
  const again = await cards(p);
  check(JSON.stringify(again.WEST.offer?.ids) === JSON.stringify(deal.WEST.offer?.ids), `same seed dealt ${JSON.stringify(again.WEST.offer?.ids)}, first time ${JSON.stringify(deal.WEST.offer?.ids)}`);
  await p.waitForFunction(() => __ewDebug.cards.EAST.owned.length === 1, { timeout: 60000 }).catch(() => {});
  const cpu = await cards(p);
  check(cpu.EAST.owned.length === 1 && again.EAST.offer?.ids.includes(cpu.EAST.owned[0]), `the computer drafted ${JSON.stringify(cpu.EAST.owned)} from ${JSON.stringify(again.EAST.offer?.ids)}`);
  check(cpu.WEST.offer && cpu.WEST.owned.length === 0, 'the computer answered the player\'s deal');
  check((await dom(p, 'EAST')).every(x => x === null), 'the computer\'s hand is shown to the player');
  await p.close();

  // ── Toggle off ────────────────────────────────────────────────────────────
  p = await open({ cards: '0' });
  await p.evaluate(() => __ewDebug.setScore('WEST', 50));
  await ticks(p, 200);
  const off = await cards(p);
  check(!off.WEST.offer && !off.EAST.offer && off.WEST.owned.length === 0, 'cards were dealt with War Cards off');
  await b.close();

  check(errors.length === 0, `page errors: ${errors.join(' | ')}`);
  console.log(JSON.stringify({ deal: deal.WEST.offer?.ids, squads: [plain, drafted], crew: [crew0, crew1], rearm: [slow, quick], income: [r0.toFixed(3), r1.toFixed(3)], colossus: big?.maxHealth, rain: after.toFixed(2) }));
  if (fails.length) { console.log('FAIL\n - ' + fails.join('\n - ')); process.exit(1); }
  console.log('PASS');
})().catch(e => { console.error(e); process.exit(1); });
