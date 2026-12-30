/**
 * The Daily Operation: one battle a day, the same for everyone.
 *
 * What each assertion would have to see to fail:
 *   - The day alone decides the battle: any two moments of one UTC day give the
 *     same one, the next day another. A year of days uses all maps evenly,
 *     every twist, and no map comes up more than twice running.
 *   - The battle that starts is the one on the card: seed, both sides' gear,
 *     what may not be bought, and the starting funds.
 *   - The player's own menu settings survive it.
 *   - A win is starred and kept, a worse second try does not overwrite it, and
 *     Rematch returns to the daily, not to free play.
 *   - Rematch after a challenge fights that challenge, with its rules.
 *   - Winning on consecutive days counts as a run; a missed day ends it.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';
const DAY = 86400000;

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const fails = [];
  const check = (ok, msg) => { if (!ok) fails.push(msg); };
  const PREFS = { v: 2, playerSide: 'EAST', cpuLevel: 'hard', gameMode: 'flags', mapType: 'URBAN', cpuPersona: 'anna' };

  const open = async (nowMs, store = {}) => {
    const ctx = await b.createBrowserContext();
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setRequestInterception(true); // the CrazyGames SDK covers the end screen on localhost
    p.on('request', r => /crazygames/i.test(new URL(r.url()).hostname) ? r.abort() : r.continue());
    await p.setViewport({ width: 1200, height: 760 });
    await p.evaluateOnNewDocument((t, prefs, s) => {
      const real = Date.now.bind(Date), t0 = real();
      Date.now = () => t + (real() - t0); // the day under test
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low');
      localStorage.setItem('ewv-prefs', JSON.stringify(prefs));
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v));
    }, nowMs, PREFS, store);
    await p.goto(BASE, { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    return { p, ctx };
  };
  const inBattle = async (p) => { await p.waitForFunction(() => window.__ewDebug && window.__ewDebug.tickCount > 12, { timeout: 60000 }); await p.bringToFront(); };
  const ended = async (p) => { await p.waitForFunction(() => document.querySelector('[data-testid="end-screen"]'), { timeout: 20000 }); await new Promise(r => setTimeout(r, 600)); };
  const stored = (p, k) => p.evaluate(x => JSON.parse(localStorage.getItem(x) || 'null'), k);

  // ── The calendar ──────────────────────────────────────────────────────────
  const start = Date.UTC(2026, 11, 24);
  let { p, ctx } = await open(start + 5 * 3600e3);
  if (!(await p.evaluate(() => typeof window.__ewDaily === 'function'))) { console.log('FAIL\n - there is no Daily Operation'); process.exit(1); }
  const year = await p.evaluate((s, d) => Array.from({ length: 365 }, (_, i) => {
    const morning = window.__ewDaily(s + i * d), night = window.__ewDaily(s + i * d + d - 1);
    return { op: morning, same: JSON.stringify(morning) === JSON.stringify(night) };
  }), start, DAY);
  check(year.every(y => y.same), 'the battle changes within a day');
  check(year.every((y, i) => y.op.no === i + 1), 'days are not numbered 1, 2, 3...');
  check(new Set(year.map(y => y.op.seed)).size === 365, 'two days share a seed');
  const maps = {}; year.forEach(y => { maps[y.op.map] = (maps[y.op.map] || 0) + 1; });
  check(Object.keys(maps).length === 7 && Object.values(maps).every(n => n === 52 || n === 53), `maps over a year: ${JSON.stringify(maps)}`);
  const twists = new Set(year.flatMap(y => y.op.twists.map(t => t.id)));
  check(twists.size === 12, `only ${twists.size} of 12 twists turn up in a year`);
  check(!year.some((y, i) => i > 1 && y.op.map === year[i - 1].op.map && y.op.map === year[i - 2].op.map), 'one map three days running');
  await ctx.close();

  // ── A day with a Colossus each, no aircraft, and one on short rations ─────
  const dayWith = (gear, rule) => year.findIndex(y => y.op.twists[0].id === gear && y.op.twists[1].id === rule);
  const di = dayWith('titans', 'grounded');
  const op = year[di].op;
  ({ p, ctx } = await open(start + di * DAY + 3600e3));
  const card = await p.evaluate(() => document.querySelector('[data-testid="daily-card"]').textContent);
  check(card.includes(op.name) && op.twists.every(t => card.includes(t.text)), `the card reads "${card}"`);
  await p.evaluate(() => document.querySelector('[data-testid="daily-card"]').click());
  await inBattle(p);
  const field = await p.evaluate(() => ({
    seed: __ewDebug.simSeed, cards: __ewDebug.cards,
    giants: __ewDebug.unitList.filter(u => u.colossus).map(u => u.team).sort(),
    heli: document.querySelector('button[data-unit="HELICOPTER"]')?.disabled, tank: document.querySelector('button[data-unit="TANK"]')?.disabled,
    chip: document.querySelector('[data-testid="daily-chip"]')?.textContent,
  }));
  check(field.seed === op.seed, `fought on seed ${field.seed}, the card's is ${op.seed}`);
  check(JSON.stringify(field.giants) === '["EAST","WEST"]', `Colossi on the field: ${field.giants}`);
  check(field.heli === true && field.tank === false, `with aircraft banned, HELI disabled=${field.heli}, TANK disabled=${field.tank}`);
  check(field.chip === `Daily #${op.no}`, `header chip: ${field.chip}`);
  await p.evaluate(m => { m === 'points' ? __ewDebug.setScore('WEST', 99) : 0; __ewDebug.winTeam('WEST'); }, op.mode);
  await ended(p);
  const first = await p.evaluate(() => document.querySelector('[data-testid="daily-result"]')?.dataset.stars);
  const log1 = await stored(p, 'ewv-daily');
  check(first === '3' && log1?.stars === 3 && log1?.no === op.no && log1?.tries === 1 && log1?.run === 1, `a quick clean win: ${first} stars, filed ${JSON.stringify(log1)}`);
  check((await stored(p, 'ewv-career'))?.dailies === 1, 'the service record did not count the daily');

  // Rematch goes back to the daily; losing it changes the tries and nothing else
  await Promise.all([p.waitForNavigation({ waitUntil: 'load' }), p.evaluate(() => Array.from(document.querySelectorAll('[data-testid="end-screen"] button')).find(x => x.textContent.includes('Rematch')).click())]);
  await inBattle(p);
  const again = await p.evaluate(() => __ewDebug.simSeed);
  check(again === op.seed, `Rematch fought seed ${again}, the daily's is ${op.seed}`);
  await p.evaluate(() => __ewDebug.winTeam('EAST'));
  await ended(p);
  const log2 = await stored(p, 'ewv-daily');
  check(log2?.stars === 3 && log2?.durSec === log1?.durSec && log2?.tries === 2 && log2?.run === 1, `after a lost second try: ${JSON.stringify(log2)}`);
  const prefs = await stored(p, 'ewv-prefs');
  check(JSON.stringify(prefs) === JSON.stringify(PREFS), `the player's menu settings became ${JSON.stringify(prefs)}`);
  await ctx.close();

  // ── Rematch after a challenge ─────────────────────────────────────────────
  ({ p, ctx } = await open(start));
  await p.evaluate(() => Array.from(document.querySelectorAll('button')).find(x => /Boots Only/i.test(x.textContent)).click());
  const rules = () => p.evaluate(() => ({ chip: document.querySelector('[data-testid="challenge-chip"]')?.textContent ?? null, tankLocked: document.querySelector('button[data-unit="TANK"]')?.disabled }));
  await inBattle(p);
  const boots = await rules();
  await p.evaluate(() => __ewDebug.winTeam('EAST'));
  await ended(p);
  await Promise.all([p.waitForNavigation({ waitUntil: 'load' }), p.evaluate(() => Array.from(document.querySelectorAll('[data-testid="end-screen"] button')).find(x => x.textContent.includes('Rematch')).click())]);
  await inBattle(p);
  const bootsAgain = await rules();
  check(boots.chip === 'Boots Only' && boots.tankLocked === true, `Boots Only opened with ${JSON.stringify(boots)}`);
  check(JSON.stringify(bootsAgain) === JSON.stringify(boots), `Rematch after Boots Only: ${JSON.stringify(bootsAgain)}`);
  await ctx.close();

  // ── Funds, and the run of days ────────────────────────────────────────────
  const bi = year.findIndex((y, i) => i > 0 && y.op.twists[1].id === 'broke' && y.op.gear !== 'colossus');
  const played = async (dayIndex, lastWon) => {
    const s = await open(start + dayIndex * DAY + 60e3, { 'ewv-daily': { no: lastWon, stars: 2, durSec: 300, tries: 1, run: 4, lastWon } });
    await s.p.evaluate(() => document.querySelector('[data-testid="daily-card"]').click());
    await inBattle(s.p);
    const money = await s.p.evaluate(() => __ewDebug.money.WEST);
    await s.p.evaluate(() => __ewDebug.winTeam('WEST'));
    await ended(s.p);
    const log = await stored(s.p, 'ewv-daily');
    await s.ctx.close();
    return { money, log };
  };
  const next = await played(bi, bi);          // yesterday's number is this index
  check(next.money > 390 && next.money < 420, `a third of $1200 came to $${next.money.toFixed(0)}`);
  check(next.log?.run === 5, `the day after a 4-day run: run ${next.log?.run}, want 5`);
  const late = await played(bi, bi - 1);      // a day was missed
  check(late.log?.run === 1, `after a missed day: run ${late.log?.run}, want 1`);
  await b.close();

  check(errors.length === 0, `page errors: ${errors.join(' | ')}`);
  console.log(JSON.stringify({ day1: year[0].op.name, maps, tested: [op.no, year[bi].op.no], stars: first, money: Math.round(next.money), runs: [next.log?.run, late.log?.run] }));
  if (fails.length) { console.log('FAIL\n - ' + fails.join('\n - ')); process.exit(1); }
  console.log('PASS');
})().catch(e => { console.error(e); process.exit(1); });
