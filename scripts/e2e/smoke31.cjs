/**
 * The menu: everything on it can be reached, and a newcomer gets a fight.
 *
 * What each assertion would have to see to fail:
 *   - Every button on the splash lies fully inside the window horizontally, at
 *     five window sizes, with the computer both off and on (the commander row
 *     only shows when it is on). At 1200px the West button used to sit off the
 *     left edge, where nothing can scroll to it.
 *   - Deploy lies fully inside the window without scrolling, at every size.
 *   - The four rows on the right share both edges. They used to have four widths.
 *     The second is two boxes, equally wide, that fill it from end to end.
 *   - A click beside the panels does nothing. It used to start the battle, with
 *     whatever was selected.
 *   - A browser that has never played deploys against a computer opponent. The
 *     default used to be hotseat: press Deploy, meet an empty field.
 *   - A saved choice of "off" is kept, so hotseat players are not overruled.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';
const SIZES = [[1920, 1080], [1400, 860], [1200, 760], [1024, 768], [844, 390]];

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const fails = [];
  const open = async (w, h, prefs) => {
    const ctx = await b.createBrowserContext();
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: w, height: h });
    await p.evaluateOnNewDocument(s => { localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-music', '0'); if (s) localStorage.setItem('ewv-prefs', s); }, prefs ? JSON.stringify(prefs) : null);
    await p.goto(BASE, { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await new Promise(r => setTimeout(r, 400));
    return { p, ctx };
  };

  for (const [w, h] of SIZES) for (const cpuLevel of ['off', 'normal']) {
    const { p, ctx } = await open(w, h, { playerSide: 'WEST', cpuLevel, gameMode: 'points', mapType: 'COUNTRYSIDE', cpuPersona: 'balanced' });
    const cut = await p.evaluate(() => {
      const splash = Array.from(document.querySelectorAll('div')).find(d => d.className.includes?.('z-[9999]'));
      return Array.from(splash.querySelectorAll('button')).map(x => ({ t: x.textContent.trim().slice(0, 24), r: x.getBoundingClientRect() }))
        .filter(x => x.r.left < 0 || x.r.right > innerWidth || x.r.top < 0).map(x => `${x.t} (${Math.round(x.r.left)}..${Math.round(x.r.right)})`);
    });
    if (cut.length) fails.push(`${w}x${h}, CPU ${cpuLevel}: outside the window: ${cut.join(', ')}`);
    const lay = await p.evaluate(() => {
      const d = Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('DEPLOY FORCES')).getBoundingClientRect();
      const box = t => document.querySelector(`[data-testid="${t}"]`).getBoundingClientRect();
      const boxes = ['daily-card', 'modes-row', 'challenges', 'online-panel'].map(box), [ops, war] = ['operations-btn', 'campaign-btn'].map(box);
      const spread = k => Math.round(Math.max(...boxes.map(r => r[k])) - Math.min(...boxes.map(r => r[k])));
      return { deploy: [Math.round(d.top), Math.round(d.bottom)], left: spread('left'), right: spread('right'), pair: [ops.left - boxes[1].left, boxes[1].right - war.right, ops.width - war.width, ops.height - war.height].map(Math.round) };
    });
    if (lay.deploy[0] < 0 || lay.deploy[1] > h) fails.push(`${w}x${h}, CPU ${cpuLevel}: Deploy at ${lay.deploy.join('..')} is not in view`);
    if (lay.left > 1 || lay.right > 1) fails.push(`${w}x${h}: the boxes on the right differ by ${lay.left} and ${lay.right} px at their edges`);
    if (lay.pair.some(d => Math.abs(d) > 1)) fails.push(`${w}x${h}: Operations and Campaign do not share their row evenly: ${lay.pair}`);
    if (w === 1400 && cpuLevel === 'normal') {
      await p.mouse.click(20, h - 20);
      await new Promise(r => setTimeout(r, 1500));
      if (!await p.evaluate(() => Array.from(document.querySelectorAll('button')).some(x => x.textContent.includes('DEPLOY FORCES')))) fails.push('a click beside the panels started the battle');
    }
    await ctx.close();
  }

  const cpuInBattle = async (prefs) => {
    const { p, ctx } = await open(1200, 760, prefs);
    await p.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('DEPLOY FORCES')).click(); });
    await p.waitForFunction(() => window.__ewDebug, { timeout: 60000 });
    const chip = await p.evaluate(() => Array.from(document.querySelectorAll('[data-testid="hud-header"] button')).map(x => x.textContent.trim()).find(t => /^CPU/.test(t)));
    await ctx.close();
    return chip;
  };
  const fresh = await cpuInBattle(null);
  if (!/^CPU (EASY|NORMAL|HARD)$/.test(fresh)) fails.push(`a first-time player deploys with "${fresh}"`);
  const hotseat = await cpuInBattle({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'COUNTRYSIDE', cpuPersona: 'balanced' });
  if (hotseat !== 'CPU OFF') fails.push(`a saved hotseat choice came back as "${hotseat}"`);
  await b.close();

  if (errors.length) fails.push(`page errors: ${errors.join(' | ')}`);
  console.log(`fresh profile: ${fresh}; saved hotseat: ${hotseat}`);
  if (fails.length) { console.log('FAIL\n - ' + fails.join('\n - ')); process.exit(1); }
  console.log('PASS');
})().catch(e => { console.error(e); process.exit(1); });
