/**
 * The buy panel and the header.
 *
 * What each assertion would have to see to fail:
 *   - A unit card without its picture, or public/units.webp out of step with
 *     UNIT_SHEET (a unit was added and scripts/unit-portraits.cjs not run).
 *   - Hovering a card tells nothing, or the tip is cut off by the panel, which
 *     scrolls and therefore clips: that is how the stats, the counters and the
 *     hotkeys went unread for months.
 *   - The tip of a card near the bottom hangs out of the window.
 *   - The header shows the score again, which the scoreboard already does.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [];
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const p = await b.newPage();
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1200, height: 720 });
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-cards', '0'); localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'DESERT' })); });
  await p.goto(BASE + '?seed=5', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
  await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewScene, { timeout: 60000 });

  // Pictures
  const cards = await p.evaluate(async () => {
    const pics = [...document.querySelectorAll('[data-unit] [data-picture]')];
    const url = pics.length ? /url\("(.*?)"\)/.exec(getComputedStyle(pics[0]).backgroundImage)[1] : null;
    const img = new Image(); if (url) { img.src = url; await img.decode().catch(() => { }); }
    return { cards: document.querySelectorAll('[data-unit]').length, pics: pics.length, kinds: new Set(pics.map(x => x.dataset.picture)).size, cells: img.naturalWidth / 128, rows: img.naturalHeight / 96, title: document.querySelector('[data-testid="hud-header"]').textContent };
  });
  check(cards.pics === cards.kinds * 2 && cards.kinds >= 20 && cards.cells === cards.kinds && cards.rows === 2, 'unit pictures: ' + JSON.stringify(cards));
  check(!/Score|Base:/.test(cards.title), 'the header repeats the score: ' + cards.title);

  // Tips: whole, on top, inside the window, on both sides
  for (const [team, unit] of [['WEST', 'TANK'], ['EAST', 'SOLDIER'], ['WEST', 'NUKE']]) {
    const at = await p.evaluate((t, u) => { const el = document.querySelector(`[data-unit="${u}"][data-team="${t}"]`); el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, team, unit);
    await p.mouse.move(600, 400); await p.mouse.move(...at);
    await p.waitForSelector('[data-testid=unit-intel]', { timeout: 8000 }).catch(() => { });
    await new Promise(r => setTimeout(r, 400)); // it fades in
    const tip = await p.evaluate(() => {
      const el = document.querySelector('[data-testid=unit-intel]');
      if (!el) return null;
      const r = el.getBoundingClientRect(), was = el.style.pointerEvents; el.style.pointerEvents = 'auto';
      const corners = [[r.left + 6, r.top + 6], [r.right - 6, r.top + 6], [r.left + 6, r.bottom - 6], [r.right - 6, r.bottom - 6]].map(([x, y]) => el.contains(document.elementFromPoint(x, y)));
      el.style.pointerEvents = was;
      return { text: el.textContent, corners, w: Math.round(r.width) };
    });
    check(tip && tip.corners.every(Boolean) && tip.w > 180 && tip.text.length > 40, `the tip for ${team} ${unit}: ${JSON.stringify(tip)}`);
  }

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify({ cards: cards.cards, pictures: cards.pics }));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
