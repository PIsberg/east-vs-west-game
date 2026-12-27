/** Canvas-fit precision: at multiple viewports, the battlefield should fill the space
 *  between header and command bar with only a few px of slack, and never overflow.
 *  Against the computer (one buy panel) and for two at one keyboard (two): the field
 *  must not squeeze the panels until their cards are cut off. */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });

  const sizes = [
    { w: 844, h: 390, mobile: true, name: 'iPhone-landscape' },
    { w: 915, h: 412, mobile: true, name: 'Android-landscape' },
    { w: 1280, h: 800, mobile: false, name: 'desktop' },
    { w: 1000, h: 620, mobile: false, name: 'small-window' },
    { w: 1920, h: 1080, mobile: false, name: 'full-hd' },
  ];

  let pass = true;
  for (const cpuLevel of ['easy', 'off']) for (const s of sizes) {
    const p = await browser.newPage();
    const errors = [];
    p.on('pageerror', e => errors.push(String(e).slice(0, 150)));
    await p.setViewport({ width: s.w, height: s.h, isMobile: s.mobile, hasTouch: s.mobile });
    await p.evaluateOnNewDocument(cpuLevel => { localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel, gameMode: 'points', mapType: 'COUNTRYSIDE' })); }, cpuLevel);
    await p.goto(BASE, { waitUntil: 'load', timeout: 90000 });
    await p.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });

    await p.evaluate(() => { Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('DEPLOY FORCES')).click(); });
    await new Promise(r => setTimeout(r, 2500));
    const m = await p.evaluate(() => {
      const header = document.querySelector('[data-testid="hud-header"]');
      const canvas = document.querySelector('canvas');
      const cmdBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.toUpperCase().includes('ECONOMY'));
      const cmdBar = cmdBtn ? cmdBtn.closest('.justify-center') : null;
      const panels = document.querySelectorAll('.overscroll-contain');
      const west = panels[0].getBoundingClientRect(), east = panels[panels.length - 1].getBoundingClientRect();
      const hr = header.getBoundingClientRect();
      const cr = canvas.getBoundingClientRect();
      const br = cmdBar ? cmdBar.getBoundingClientRect() : null;
      const cards = [...document.querySelectorAll('[data-unit]')];
      const cut = cards.filter(c => { const b = c.getBoundingClientRect(), r = c.closest('[data-panel]').getBoundingClientRect(); return b.left < r.left - 1 || b.right > r.right + 1; }).length;
      return {
        panels: panels.length, cards: cards.length, cut,
        gapTop: Math.round(cr.top - hr.bottom),
        gapBottom: br ? Math.round(br.top - cr.bottom) : null,
        cmdBottomToViewport: br ? Math.round(window.innerHeight - br.bottom) : null,
        hSlack: Math.round((cr.left - west.right) + ((panels.length > 1 ? east.left : window.innerWidth) - cr.right)),
        canvas: { w: Math.round(cr.width), h: Math.round(cr.height) },
        hOverflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    // A fixed 16:9 canvas can only fill one axis: pass when nothing overflows and
    // the binding axis is tight (vertical slack small OR horizontal slack small).
    const vSlack = m.gapTop + (m.gapBottom ?? 0);
    const tight = vSlack <= 40 || m.hSlack <= 32;
    const ok = m.hOverflow <= 0 && m.gapTop >= 0 && (m.gapBottom === null || m.gapBottom >= 0) && tight && errors.length === 0
      && m.panels === (cpuLevel === 'off' ? 2 : 1) && m.cards > 0 && m.cut === 0;
    pass = pass && ok;
    console.log(`${(cpuLevel === 'off' ? '2 players ' : 'vs CPU    ') + s.name.padEnd(18)} cards cut ${m.cut}/${m.cards} | canvas ${String(m.canvas.w).padStart(4)}x${String(m.canvas.h).padStart(3)} | gapTop ${m.gapTop} | gapBottom ${m.gapBottom} | hSlack ${m.hSlack} | belowCmd ${m.cmdBottomToViewport} | hOverflow ${m.hOverflow} ${ok ? 'OK' : '<<FAIL'}`);
    if (s.name === 'iPhone-landscape' || s.name === 'desktop') await p.screenshot({ path: require('os').tmpdir() + '/ewv-fit-' + s.name + '-' + cpuLevel + '.png' });
    await p.close();
  }
  await browser.close();
  console.log(pass ? 'PASS' : 'FAIL');
  process.exit(pass ? 0 : 1);
})().catch(e => { console.error('SMOKE9 FAILED:', e.message); process.exit(1); });
