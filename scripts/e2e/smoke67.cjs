/**
 * The hard choice (warCards.ts): a hand in which every card is bad.
 *
 * What each assertion would have to see to fail:
 *   - A hand that is no choice: fewer than three, two that hurt in the same place,
 *     a good one among them, one that would hurt nobody (no machines to sabotage,
 *     no men to desert), or another one for the same seed.
 *   - Bad cards that turn up where only good ones belong: a deal, the spoils of the
 *     Long March.
 *   - A hand that can be sat out: by waiting, or because the next good deal wipes it away.
 *   - A card that does nothing, or does it to the other side. The computer's riflemen
 *     are bought on another path than yours, so Trench Fever and Thin Ranks look at both.
 *   - A smart computer that lets its tanks be sabotaged when it has twelve of them.
 *   - Hands nobody can read: no heading, no clock, no key that picks.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const open = async (cpu) => {
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: 1200, height: 780 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(cpu => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '1', 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: cpu, gameMode: 'points', mapType: 'DESERT' }) })) localStorage.setItem(k, v); }, cpu);
    await p.goto(BASE + '?seed=7', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
    await p.evaluate(() => {
      window.go = n => __ewDebug.fastForward(n);
      window.tell = async () => { await new Promise(r => setTimeout(r, 150)); go(1); await new Promise(r => setTimeout(r, 150)); }; // the HUD hears of it ten times a second
      window.of = (team, type) => __ewDebug.roster().filter(u => u.team === team && (!type || u.type === type));
    });
    return p;
  };

  let p = await open('off');
  if (!(await p.evaluate(() => !!window.__ewCards?.WOES))) { console.log('FAIL\nthe game knows no bad cards'); process.exit(1); }

  // ── The hand ──────────────────────────────────────────────────────────────
  out.hands = await p.evaluate(() => {
    const C = __ewCards, all = Object.keys(C.WOES), seen = {}, wrong = [];
    const army = [...Array(8).fill('SOLDIER'), 'TANK', 'JEEP'], few = ['SOLDIER', 'TANK'];
    for (let seed = 1; seed <= 400; seed++) for (const team of ['WEST', 'EAST']) for (const n of [0, 1]) {
      const h = C.dealWoes(seed, team, n, ['levy'], army), f = C.dealWoes(seed, team, n, [], few);
      h.forEach(id => { seen[id] = (seen[id] ?? 0) + 1; });
      const places = h => new Set(h.map(id => C.WOES[id].field)).size;
      if (h.length !== 3 || places(h) !== 3 || h.includes('levy') || f.length !== 3 || f.includes('sabotage') || f.includes('desertion') || String(h) !== String(C.dealWoes(seed, team, n, ['levy'], army))) wrong.push([seed, team, n, h, f]);
      for (const stage of [0, 1, 2, 5]) if (C.dealCards(seed, team, stage, []).some(C.isWoe)) wrong.push(['a good deal', seed]);
    }
    // The spoils of a march, every battle on the road
    const M = __ewMarch; let spoils = 0;
    for (let seed = 1; seed <= 60; seed++) try { const m = M.enlist(seed); for (const s of M.spoils({ ...m, at: m.at ?? 0 }) ?? []) { spoils++; if (s.kind === 'card' && C.isWoe(s.id)) wrong.push(['spoils', seed, s.id]); } } catch { /* no spoils on the first stop */ }
    // Whoever has twelve tanks does not take the sabotage; whoever has none does not care for the fever
    const pick = (offer, army) => { const n = {}; for (let s = 1; s <= 200; s++) { const id = offer[C.woePick(s, 'EAST', 0, offer, true, army, 200)]; n[id] = (n[id] ?? 0) + 1; } return n; };
    return { never: all.filter(id => id !== 'levy' && !seen[id]), wrong: wrong.slice(0, 3), n: all.length,
      tanks: pick(['sabotage', 'fever', 'roads'], [...Array(12).fill('TANK'), 'SOLDIER']), men: pick(['sabotage', 'fever', 'roads'], [...Array(24).fill('SOLDIER'), 'TANK']) };
  });
  check(!out.hands.never.length && !out.hands.wrong.length && out.hands.n >= 12, `hands: ${JSON.stringify(out.hands)}`);
  check((out.hands.tanks.sabotage ?? 0) < 5 && (out.hands.men.fever ?? 0) < 5 && out.hands.men.sabotage > 100, `what the computer takes: ${JSON.stringify([out.hands.tanks, out.hands.men])}`);

  // ── When it comes, what one sees, and that one cannot sit it out ──────────
  out.table = await p.evaluate(async () => {
    const d = () => __ewDebug.cards, r = {};
    __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    __ewDebug.setScore('WEST', 14); go(20); await tell();
    r.first = d().WEST.offer?.stage;
    __ewDebug.setScore('WEST', 27); go(910); await tell(); // the good one was never answered
    r.good = d().WEST.owned.slice();
    const h = d().WEST.offer; r.hard = h?.ids.every(__ewCards.isWoe); r.both = !!d().EAST.offer?.until;
    r.title = document.querySelector('[data-testid=draft-WEST]')?.textContent.includes('least bad');
    r.clock = parseFloat(document.querySelector('[data-testid=hard-clock-WEST]')?.style.width);
    __ewDebug.setScore('WEST', 40); go(700); await tell(); // the second good deal is due and waits
    r.still = d().WEST.offer?.stage === h?.stage;
    r.later = parseFloat(document.querySelector('[data-testid=hard-clock-WEST]')?.style.width);
    r.ids = h?.ids;
    return r;
  });
  check(out.table.first === 0 && out.table.good.length === 1 && out.table.hard && out.table.both, `after the first good deal three bad ones, for both: ${JSON.stringify(out.table)}`);
  check(out.table.title && out.table.clock > 90 && out.table.later < 45 && out.table.still, `a heading, a clock that runs, and the next good deal waits: ${JSON.stringify(out.table)}`);
  await p.keyboard.press('KeyW');
  out.pick = await p.evaluate(async (ids) => {
    await tell(); go(3); await tell();
    const mine = __ewDebug.cards.WEST; const r = { took: mine.owned.at(-1) === ids[1], chip: !!document.querySelector('[data-testid=cards-WEST]')?.textContent.includes(__ewCards.WOES[ids[1]].icon) };
    const e = __ewDebug.cards.EAST, first = e.offer?.ids[0]; go(480); await tell();
    r.waited = __ewDebug.cards.EAST.owned.includes(first);
    return r;
  }, out.table.ids);
  check(out.pick.took && out.pick.chip, `the W key picks the middle one, and it is shown: ${JSON.stringify(out.pick)}`);
  check(out.pick.waited, `whoever waits gets the first one: ${JSON.stringify(out.pick)}`);
  await p.close();

  // ── What they do ──────────────────────────────────────────────────────────
  p = await open('off');
  out.does = await p.evaluate(async () => {
    const r = {}, give = async (id, t = 'WEST') => { __ewDebug.giveCard(t, id); await tell(); }, money = () => ({ ...__ewDebug.money });
    window.requestAnimationFrame = () => 0;
    __ewDebug.flatten(); __ewDebug.setWeather('clear', 600);
    for (const t of ['WEST', 'EAST']) __ewDebug.stance(t, 'hold');
    const put = (t, type, n, x) => { for (let i = 0; i < n; i++) __ewDebug.spawn(t, type, x, 150 + i * 24); };
    // How far a tank gets and how far a man, while nobody shells them
    __ewDebug.stance('WEST', 'advance');
    const far = type => { __ewDebug.flatten(); /* and no wreck to drive round */ __ewDebug.spawn('WEST', type, 60, 420); const a = of('WEST', type)[0].x; go(200); const z = of('WEST', type)[0].x; __ewDebug.kill('WEST'); go(5); return z - a; };
    const quick = [far('TANK'), far('SOLDIER')]; await give('fuel'); r.fuel = [far('TANK') / quick[0], far('SOLDIER') / quick[1]]; await give('boots'); r.boots = [far('TANK') / quick[0], far('SOLDIER') / quick[1]];
    __ewDebug.stance('WEST', 'hold');
    await tell(); let m = money(); await give('levy'); go(1); await tell(); r.levy = [money().WEST - m.WEST, money().EAST - m.EAST];
    // The enemy earns more from now on, and nobody else
    const earns = async () => { await tell(); const a = money(); go(1500); await tell(); return [money().WEST - a.WEST, money().EAST - a.EAST]; };
    m = await earns(); await give('codebook'); const richer = await earns(); r.codebook = [richer[0] / m[0], richer[1] / m[1]];
    put('WEST', 'SOLDIER', 9, 60); put('WEST', 'TANK', 3, 110); put('EAST', 'SOLDIER', 9, 740); put('EAST', 'TANK', 3, 690); go(2);
    const hp = (t, type) => of(t, type).map(u => Math.round(u.health));
    const tank = hp('WEST', 'TANK')[0], man = hp('WEST', 'SOLDIER')[0];
    await give('sabotage'); r.sabotage = [hp('WEST', 'TANK')[0] / tank, hp('EAST', 'TANK')[0] / tank];
    __ewDebug.spawn('WEST', 'TANK', 110, 400); r.sabotage.push(hp('WEST', 'TANK').at(-1) / tank);
    await give('fever'); r.fever = [hp('WEST', 'SOLDIER')[0] / man, hp('EAST', 'SOLDIER')[0] / man];
    __ewDebug.spawn('WEST', 'SOLDIER', 60, 400); r.fever.push(Math.min(...hp('WEST', 'SOLDIER')) / man); __ewDebug.kill('WEST', 'SOLDIER'); go(2);
    put('WEST', 'SOLDIER', 9, 60); go(2);
    await give('roads'); go(1); const mines = __ewDebug.roster().filter(u => /^MINE/.test(u.type)); r.roads = [mines.length, mines.every(u => u.team === 'EAST' && u.x < 400 && u.x > 100)];
    go(1300); r.roads.push(__ewDebug.roster().filter(u => /^MINE/.test(u.type)).length);
    await give('grounded'); go(1); await tell(); r.grounded = [__ewDebug.airOps.WEST, __ewDebug.airOps.EAST];
    const before = hp('WEST', 'SOLDIER').reduce((a, b) => a + b, 0) + hp('WEST', 'TANK').reduce((a, b) => a + b, 0);
    __ewDebug.kill('EAST'); await give('spotted'); go(2450); /* two salvoes */ r.spotted = 1 - (hp('WEST', 'SOLDIER').reduce((a, b) => a + b, 0) + hp('WEST', 'TANK').reduce((a, b) => a + b, 0)) / before;
    // The East's men, because shells fall on the West's by now
    __ewDebug.kill('WEST'); go(200); put('WEST', 'SOLDIER', 9, 60); put('EAST', 'SOLDIER', 9, 740); go(2); await tell();
    const kills = () => JSON.stringify([__ewDebug.hero, __ewDebug.stats?.EAST?.lost]); const k0 = kills(), w$ = money().WEST;
    await give('desertion', 'EAST'); go(1); await tell(); r.desertion = [of('EAST', 'SOLDIER').length, of('WEST', 'SOLDIER').length, kills() === k0, money().WEST - w$]; go(1130); r.desertion.push(of('EAST', 'SOLDIER').length);
    // What lasts: the numbers the engine reads
    const M = ids => __ewCards.cardMods(ids), z = M([]), all = M(['levy', 'austerity', 'nomedals', 'boots', 'fuel', 'barrels', 'grounded', 'thin']);
    r.mods = [z.refund, all.refund, all.income - z.income, all.bounty, all.footSpeed, all.machineSpeed, all.machineReload, all.machineDamage, all.airRearm, __ewCards.squadOf(all), __ewCards.squadOf(M(['thin', 'conscription']))];
    return r;
  });
  await p.close();
  const d = out.does, near = (a, b, e = 0.03) => Math.abs(a - b) <= e;
  check(near(d.levy[0], -400, 12) && near(d.levy[1], 0, 12), `War Levy: ${d.levy}`);
  check(near(d.codebook[0], 1, 0.04) && near(d.codebook[1], 1.2, 0.05), `Codebook Sold, what we and they earn: ${d.codebook}`);
  check(near(d.sabotage[0], 0.75) && d.sabotage[1] === 1 && near(d.sabotage[2], 0.75), `Sabotage, now, theirs, later: ${d.sabotage}`);
  check(near(d.fever[0], 0.8, 0.05) && d.fever[1] === 1 && near(d.fever[2], 0.8, 0.05), `Trench Fever, now, theirs, later: ${d.fever}`);
  check(d.desertion[0] === 6 && d.desertion[1] === 9 && d.desertion[2] && d.desertion[3] < 12 && d.desertion[4] === 3, `Desertion leaves 6 of 9 men and takes 3 more in 15 s, and is nobody's kill: ${d.desertion}`);
  check(d.roads[0] === 6 && d.roads[1] && d.roads[2] > 6 && d.roads[2] <= 9, `Mined Roads: ${d.roads}`);
  check(d.grounded[0] > 0 && d.grounded[1] === 0, `Grounded: ${d.grounded}`);
  check(d.spotted > 0.05, `Spotted took ${d.spotted} of them`);
  check(near(d.fuel[0], 0.75) && near(d.fuel[1], 1), `Supply Shortage: a tank and a man get ${d.fuel} as far`);
  check(near(d.boots[0], 0.75) && near(d.boots[1], 0.75), `Worn Boots, on top of that: ${d.boots}`);
  check([1, 0, -0.2, 0.7, 0.75, 0.75, 1.25, 0.7, 1.6, 2, 3].every((v, i) => near(d.mods[i], v, 0.001)), `what lasts: ${d.mods}`);

  // ── The computer: picks for itself, and buys thin, feverish squads ────────
  p = await open('hard');
  out.cpu = await p.evaluate(async () => {
    __ewDebug.setMoney('EAST', 3000); __ewDebug.giveCard('EAST', 'thin'); __ewDebug.giveCard('EAST', 'fever');
    const r = { squads: {}, weak: 0, men: 0 }, seen = new Set();
    for (let i = 0; i < 700 && r.men < 6; i++) { // at their own edge: an APC on the way lets three out as well
      go(4); const fresh = of('EAST', 'SOLDIER').filter(u => !seen.has(u.id) && u.x > 755); fresh.forEach(u => { seen.add(u.id); r.men++; if (u.health <= 16) r.weak++; });
      if (fresh.length) r.squads[fresh.length] = (r.squads[fresh.length] ?? 0) + 1;
    }
    __ewDebug.hardChoice(); go(100); await tell(); const h = __ewDebug.cards.EAST.offer; r.thinks = !!h?.until; go(140); await tell();
    r.done = !__ewDebug.cards.EAST.offer?.until && h?.ids.includes(__ewDebug.cards.EAST.owned.at(-1)); r.mine = !!__ewDebug.cards.WEST.offer;
    return r;
  });
  check(out.cpu.men >= 4 && out.cpu.weak === out.cpu.men && !out.cpu.squads[3] && out.cpu.squads[2] > 0, `the computer's squads: ${JSON.stringify(out.cpu)}`);
  check(out.cpu.thinks && out.cpu.done && out.cpu.mine, `the computer chooses for itself only: ${JSON.stringify(out.cpu)}`);

  await b.close();
  console.log(JSON.stringify(out));
  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
