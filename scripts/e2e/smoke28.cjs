/**
 * Battle HUD: a scoreboard on the battlefield you can read at a glance, the
 * player's cash next to the things it buys, and callouts for kill streaks.
 *
 * What each assertion would have to see to fail:
 *   - The scoreboard shows both scores and its bars are proportional to them
 *     (a bar that ignores its score is decoration, not information).
 *   - In base-HP mode it shows the bases' hit points instead.
 *   - The command bar carries the player's money. It used to live only as
 *     10px text in the header, far from the buttons that spend it.
 *   - The first kill announces FIRST BLOOD for the killing side.
 *   - Three quick kills are NOT a streak; five or more are, credited to the
 *     side that did the killing.
 *   - Units that die by breaking through (they leave the field with health 0)
 *     must not count as kills for the other side.
 */
const puppeteer = require('puppeteer-core');

const PORT = process.env.EW_PORT || 3000;

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const fails = [];
  const check = (ok, msg) => { if (!ok) fails.push(msg); };

  const open = async (mode) => {
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: 1280, height: 800 });
    await p.evaluateOnNewDocument((m) => {
      localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low');
      localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: m, mapType: 'WINTER' }));
    }, mode);
    await p.goto(`http://localhost:${PORT}/east-vs-west-game/?seed=101&speed=4`, { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('DEPLOY FORCES')).click(); });
    await p.waitForFunction(() => window.__ewDebug && window.__ewDebug.music && window.__ewDebug.music.calls > 3, { timeout: 60000 });
    return p;
  };
  const next = async (p, n = 2) => {
    const c = await p.evaluate(() => __ewDebug.music.calls);
    await p.waitForFunction((c0, k) => __ewDebug.music.calls >= c0 + k, { timeout: 30000 }, c, n);
  };

  const p = await open('points');

  // ── Scoreboard ────────────────────────────────────────────────────────────
  await p.evaluate(() => { __ewDebug.setScore('WEST', 34); __ewDebug.setScore('EAST', 43); }); // under 10 apart, or West's reserves march in with a callout of their own
  await next(p, 3);
  await new Promise(r => setTimeout(r, 900)); // bar width eases
  const board = await p.evaluate(() => {
    const q = id => document.querySelector(`[data-testid="${id}"]`);
    if (!q('scoreboard')) return null;
    const frac = id => { const f = q(id); return f.getBoundingClientRect().width / f.parentElement.getBoundingClientRect().width; };
    return { w: q('score-WEST').textContent, e: q('score-EAST').textContent, wBar: frac('bar-WEST'), eBar: frac('bar-EAST') };
  });
  check(board, 'no scoreboard on the battlefield');
  if (board) {
    check(board.w === '34' && board.e === '43', `scoreboard reads ${board.w}/${board.e}, want 34/43`);
    check(Math.abs(board.wBar - 0.34) < 0.04, `West bar fills ${board.wBar.toFixed(2)} of its track, want 0.34`);
    check(Math.abs(board.eBar - 0.43) < 0.04, `East bar fills ${board.eBar.toFixed(2)} of its track, want 0.43`);
  }
  const cash = await p.evaluate(() => ({ el: document.querySelector('[data-testid="cash-WEST"]')?.textContent ?? null, money: __ewDebug.money.WEST }));
  check(cash.el && Math.abs(Number(cash.el.replace(/[^0-9]/g, '')) - cash.money) < 60, `command bar cash reads ${cash.el}, engine has $${cash.money}`);

  // ── Callouts ──────────────────────────────────────────────────────────────
  const callout = () => p.evaluate(() => ({ c: __ewDebug.callout ?? null, dom: document.querySelector('[data-testid="callout"]')?.textContent ?? null }));
  const spawnN = (n, x) => p.evaluate((n, x) => { for (let i = 0; i < n; i++) __ewDebug.spawn('EAST', 'SOLDIER', x, 200 + i * 25); }, n, x);

  // Six men walk off the West edge: breakthroughs, not kills
  await spawnN(6, 2);
  await p.waitForFunction(() => __ewDebug.score.EAST >= 49, { timeout: 30000 }).catch(() => {});
  await next(p, 2);
  const through = await callout();
  check(!through.c, `breakthroughs were announced as kills: ${JSON.stringify(through.c)}`);

  // x = 740: well clear of the occupiable houses, which swallow infantry
  await spawnN(3, 740); await next(p, 2);
  await p.evaluate(() => __ewDebug.kill('EAST')); await next(p, 2);
  const first = await callout();
  check(first.c && /first blood/i.test(first.c.title) && first.c.team === 'WEST', `three opening kills should read FIRST BLOOD for West, got ${JSON.stringify(first.c)}`);
  check(first.dom && /first blood/i.test(first.dom), `callout not on screen: ${first.dom}`);

  // Let the streak window lapse, then a real one
  const t0 = await p.evaluate(() => __ewDebug.simNowMs);
  await p.waitForFunction(t => __ewDebug.simNowMs > t + 6000, { timeout: 60000 }, t0);
  await spawnN(6, 740); await next(p, 2);
  await p.evaluate(() => __ewDebug.kill('EAST')); await next(p, 2);
  const streak = await callout();
  check(streak.c && streak.c.team === 'WEST' && streak.c.tier >= 1 && /6/.test(streak.c.sub ?? ''), `six kills at once should be a streak for West, got ${JSON.stringify(streak.c)}`);
  await p.close();

  // ── Base-HP mode ──────────────────────────────────────────────────────────
  const p2 = await open('basehp');
  await next(p2, 2);
  const hp = await p2.evaluate(() => ({ w: document.querySelector('[data-testid="score-WEST"]')?.textContent ?? null, engine: __ewDebug.baseHP.WEST }));
  check(hp.w === String(hp.engine), `base-HP scoreboard reads ${hp.w}, engine has ${hp.engine}`);

  check(errors.length === 0, `page errors: ${errors.join(' | ')}`);
  await b.close();
  console.log(JSON.stringify({ board, cash, first: first.c, streak: streak.c, hp }));
  if (fails.length) { console.log('FAIL\n - ' + fails.join('\n - ')); process.exit(1); }
  console.log('PASS');
})().catch(e => { console.error(e); process.exit(1); });
