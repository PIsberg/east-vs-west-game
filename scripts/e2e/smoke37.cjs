/**
 * The two rules that keep a battle open: counter-offensives and escalation.
 *
 * What each assertion would have to see to fail:
 *   - West is 25 points behind and no reserves come, they cost money, or East's
 *     tanks on West's doorstep survive the barrage: the launch came unhooked.
 *   - The barrage breaks a bridge: West's own reserves could not cross it.
 *   - A counter-offensive when the sides are nearly level, or twice for the same
 *     step: the rule in counterDue() broke.
 *   - A jeep crossing after 3:00 is worth anything but 2, after 6:00 but 3, or
 *     the scoreboard does not say so.
 *   - A challenge, whose limits were set for the old rules, plays by the new ones.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [];
  const open = async start => {
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: 900, height: 640 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-cards', '0'); localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'ARCHIPELAGO' })); });
    await p.goto(BASE + '?seed=101', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(start);
    await p.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
    return p;
  };
  const p = await open(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());

  const r = await p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const count = t => __ewDebug.unitList.filter(u => u.team === t).length;
    const out = {};
    __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    const br = __ewDebug.bridges.filter(b => b.x < 400);
    // three tanks at West's door, one of them on a bridge
    __ewDebug.spawn('EAST', 'TANK', 90, 200); __ewDebug.spawn('EAST', 'TANK', 90, 330); __ewDebug.spawn('EAST', 'TANK', br[0].x, br[0].y);
    await wait(700);
    out.before = { west: count('WEST'), east: count('EAST') };
    const m0 = __ewDebug.fastForward(0).money.WEST;
    __ewDebug.setScore('EAST', 25);
    const m1 = __ewDebug.fastForward(150).money.WEST;
    await wait(700);
    out.first = { west: count('WEST'), east: count('EAST'), launched: __ewDebug.counter.WEST.launched, paid: Math.round(m0 - m1), broken: __ewDebug.bridges.filter(b => b.state === 'broken').length, title: __ewDebug.callout?.title };
    __ewDebug.fastForward(200); await wait(700);
    out.again = __ewDebug.counter.WEST.launched;
    __ewDebug.setScore('WEST', 45); __ewDebug.setScore('EAST', 51);
    __ewDebug.fastForward(30); await wait(700);
    out.level = { launched: [__ewDebug.counter.WEST.launched, __ewDebug.counter.EAST.launched], called: __ewDebug.counter.WEST.called };

    // Escalation, on an empty field. One jeep per stage.
    const run = async tick => {
      __ewDebug.kill('WEST'); __ewDebug.kill('EAST');
      __ewDebug.setScore('WEST', 0); __ewDebug.setScore('EAST', 0);
      const now = __ewDebug.fastForward(0).tick;
      __ewDebug.fastForward(tick - now);
      __ewDebug.kill('WEST'); __ewDebug.kill('EAST');
      __ewDebug.stance('WEST', 'advance');
      __ewDebug.fastForward(2);
      const s0 = __ewDebug.fastForward(0).score.WEST;
      __ewDebug.spawn('WEST', 'JEEP', 785, 300);
      const s1 = __ewDebug.fastForward(120).score.WEST;
      await wait(900);
      return { points: s1 - s0, shown: document.querySelector('[data-testid="points-mult"]')?.textContent ?? '' };
    };
    out.early = await run(5000); out.late = await run(180 * 75 + 60); out.last = await run(360 * 75 + 60);
    out.notches = document.querySelectorAll('[data-testid="counter-notch"]').length;
    return out;
  });
  const check = (ok, what) => { if (!ok) fails.push(what); };
  check(r.first.launched === 1 && r.first.west - r.before.west >= 10, `25 behind: ${JSON.stringify(r.first)}`);
  check(r.first.east < r.before.east, `the barrage hit nobody: ${r.before.east} East units before, ${r.first.east} after`);
  check(r.first.paid <= 0, `the reserves cost $${r.first.paid}`);
  check(r.first.broken === 0, 'the barrage broke a bridge');
  check(/counter/i.test(r.first.title ?? ''), `headline reads "${r.first.title}"`);
  check(r.again === 1, 'the same step launched twice');
  check(r.level.launched[0] === 1 && r.level.called === 2, `45-51: ${JSON.stringify(r.level)}`);
  check(r.early.points === 1 && r.early.shown === '', `early jeep: ${JSON.stringify(r.early)}`);
  check(r.late.points === 2 && r.late.shown === '×2', `after 3:00: ${JSON.stringify(r.late)}`);
  check(r.last.points === 3 && r.last.shown === '×3', `after 6:00: ${JSON.stringify(r.last)}`);
  check(r.notches === 6, `${r.notches} notches on the scoreboard`);
  await p.close();

  const c = await open(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('First Blood')).click());
  const ch = await c.evaluate(async () => {
    __ewDebug.setScore('EAST', 30);
    const { tick } = __ewDebug.fastForward(180 * 75 + 60);
    await new Promise(r => setTimeout(r, 900));
    return { tick, launched: __ewDebug.counter.WEST.launched, mult: __ewDebug.counter.mult, notches: document.querySelectorAll('[data-testid="counter-notch"]').length };
  });
  check(ch.tick > 180 * 75 && !ch.launched && ch.mult === 1 && !ch.notches, `a challenge: ${JSON.stringify(ch)}`);

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  await b.close();
  console.log(JSON.stringify({ ...r, challenge: ch }));
  if (fails.length) { console.log('FAIL\n - ' + fails.join('\n - ')); process.exit(1); }
  console.log('PASS');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
