/**
 * The service record and the end screen.
 *
 * What each assertion would have to see to fail:
 *   - A win against the CPU is filed: the stored XP is the sum of the lines the
 *     end screen lists, the medals earned are the right ones, and enough XP
 *     shows a promotion.
 *   - Brutal earns its medal and Giant Slayer, and the menu shows all five levels.
 *   - A comeback is told apart from a clean sheet by the course of the match.
 *   - A loss still pays, but ends the winning run.
 *   - The record is on the menu after a reload, and absent before any battle.
 *   - Hotseat files nothing: there is no "you" to credit.
 *   - The heading and both buttons of the end screen can be seen and pressed at
 *     desktop and phone size (on phones they used to lie outside the canvas).
 *   - Duration is time fought: a pause does not count, on the end screen or in
 *     the match history, nor against a timed challenge.
 *   - Fireworks fly for a win, not for a loss, and not under reduced motion.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const fails = [];
  const check = (ok, msg) => { if (!ok) fails.push(msg); };

  /** One battle, ended by `play`; returns what the end screen and storage say */
  const battle = async ({ cpu = 'normal', career = null, size = [1200, 760], motion = 'no-preference', play, loser = false }) => {
    const ctx = await b.createBrowserContext();
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    // The CrazyGames SDK covers the end screen with a stand-in ad on localhost
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/i.test(new URL(r.url()).hostname) ? r.abort() : r.continue());
    await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: motion }]);
    await p.setViewport({ width: size[0], height: size[1] });
    await p.evaluateOnNewDocument((c, k) => {
      if (sessionStorage.getItem('seeded')) return; // keep what the battle stored across the reload
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-cards', '0');
      localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: c, gameMode: 'points', mapType: 'DESERT', cpuPersona: 'balanced' }));
      if (k) localStorage.setItem('ewv-career', JSON.stringify(k));
    }, cpu, career);
    const url = BASE + '?seed=4242';
    const menu = () => p.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.goto(url, { waitUntil: 'load', timeout: 60000 });
    await menu();
    // The bar of a choice hides what does not fit into it
    const clipped = await p.evaluate(() => [...document.querySelectorAll('button[aria-pressed]')].filter(x => x.getBoundingClientRect().right > x.parentElement.getBoundingClientRect().right + 1).map(x => x.textContent));
    const cardBefore = await p.evaluate(() => !!document.querySelector('[data-testid="service-card"]'));
    await p.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('DEPLOY FORCES')).click(); });
    await p.waitForFunction(() => window.__ewDebug && window.__ewDebug.tickCount > 5, { timeout: 60000 });
    await p.bringToFront();
    if (play) await play(p);
    await p.evaluate(t => __ewDebug.winTeam(t), loser ? 'EAST' : 'WEST');
    await p.waitForFunction(() => /VICTORY|DEFEAT|WINS/.test(document.body.textContent), { timeout: 20000 });
    await new Promise(r => setTimeout(r, 3200)); // veil, bar and promotion have run
    const out = await p.evaluate(() => {
      const q = s => document.querySelector(s);
      const seen = el => { if (!el) return 'not there'; const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!hit && (hit === el || el.contains(hit)) ? true : `${hit?.tagName}.${hit?.className} at ${Math.round(r.x)},${Math.round(r.y)}`; };
      const btn = t => Array.from(document.querySelectorAll('[data-testid="end-screen"] button')).find(x => x.textContent.includes(t));
      const fw = q('[data-testid="fireworks"]');
      let lit = 0;
      if (fw && fw.width) { const d = fw.getContext('2d').getImageData(0, 0, fw.width, fw.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) lit++; }
      return {
        career: JSON.parse(localStorage.getItem('ewv-career') || 'null'),
        fought: Math.round(__ewDebug.tickCount / 75), // 75 ticks to the second
        duration: (m => m ? Number(m[1]) * 60 + Number(m[2]) : null)(/Duration\s*(\d+)m (\d+)s/i.exec(q('[data-testid="end-screen"]').textContent)),
        history: JSON.parse(localStorage.getItem('ewv-history') || '[]')[0]?.dur,
        gains: Array.from(document.querySelectorAll('[data-testid="debrief"] li span:last-child')).map(x => Number(x.textContent)),
        medals: Array.from(document.querySelectorAll('[data-medal]')).map(x => x.dataset.medal).sort(),
        promoted: q('[data-testid="promoted"]')?.textContent ?? null,
        visible: { heading: seen(q('[data-testid="end-screen"] h2')), rematch: seen(btn('Rematch')), menu: seen(btn('Menu')) },
        lit,
      };
    });
    await p.goto(url, { waitUntil: 'load', timeout: 60000 });
    await menu();
    const cardXp = await p.evaluate(() => Number(document.querySelector('[data-testid="service-card"]')?.dataset.xp ?? NaN));
    await ctx.close();
    return { ...out, clipped, cardBefore, cardXp };
  };
  const sum = a => a.reduce((n, x) => n + x, 0);

  // A first, clean, quick win
  const win = await battle({});
  check(!win.cardBefore, 'a player with no battles already has a record card');
  check(win.career?.battles === 1 && win.career?.wins === 1 && win.career?.streak === 1, `first win was filed as ${JSON.stringify(win.career)}`);
  check(win.career && win.gains.length > 1 && win.career.xp === sum(win.gains), `stored XP ${win.career?.xp} is not the sum of the lines shown ${JSON.stringify(win.gains)}`);
  check(JSON.stringify(win.medals) === JSON.stringify(['first-win', 'lightning', 'shutout']), `first win earned ${JSON.stringify(win.medals)}`);
  check(/Corporal/.test(win.promoted ?? ''), `promotion line says ${win.promoted}`);
  check(win.cardXp === win.career?.xp, `the menu card shows ${win.cardXp} XP, stored ${win.career?.xp}`);
  check(win.lit > 0, 'no fireworks for a win');

  // The Brutal computer has a medal of its own, and pays more than any other
  const wolf = await battle({ cpu: 'brutal' });
  check(['brutal', 'giant-slayer', 'first-win'].every(m => wolf.medals.includes(m)), `beating Brutal earned ${JSON.stringify(wolf.medals)}`);
  check(!win.medals.includes('brutal') && wolf.gains[0] === 250, `a win against Brutal pays ${wolf.gains[0]}`);
  check(!wolf.clipped.length, `the menu cuts off ${wolf.clipped}`);

  // Forty behind, then the win; on a phone
  const back = await battle({
    size: [844, 390], motion: 'reduce',
    play: async p => {
      const press = t => p.evaluate(x => Array.from(document.querySelectorAll('[data-testid="hud-header"] button')).find(b => b.textContent.trim() === x).click(), t);
      await press('Pause');
      await new Promise(r => setTimeout(r, 6000));
      await press('Resume');
      await p.evaluate(() => __ewDebug.setScore('EAST', 40));
      await p.evaluate(() => __ewDebug.fastForward(420)); // the score is sampled now and then
      await p.evaluate(() => __ewDebug.setScore('WEST', 90));
    },
  });
  check(back.medals.includes('comeback') && !back.medals.includes('shutout'), `a comeback from 0-40 earned ${JSON.stringify(back.medals)}`);
  check(back.duration !== null && Math.abs(back.duration - back.fought) <= 1 && Math.abs(back.history - back.fought) <= 1, `${back.fought}s fought and 6s paused: the end screen says ${back.duration}s, the history ${back.history}s`);
  check(!back.clipped.length, `on a phone the menu cuts off ${back.clipped}`);
  check(back.lit === 0, 'fireworks ignore reduced motion');
  for (const [name, r] of [['1200x760', win], ['844x390', back]]) for (const [what, ok] of Object.entries(r.visible)) check(ok === true, `${name}: the end screen's ${what} cannot be reached (${ok})`);

  // A loss, by someone on a run
  const vet = { xp: 560, battles: 9, wins: 5, streak: 3, bestStreak: 3, kills: 200, mapsWon: ['URBAN'], medals: ['first-win'] };
  const loss = await battle({ career: vet, loser: true });
  check(loss.career?.streak === 0 && loss.career?.bestStreak === 3 && loss.career?.wins === 5 && loss.career?.battles === 10, `a loss was filed as ${JSON.stringify(loss.career)}`);
  check(loss.career?.xp === 560 + sum(loss.gains) && sum(loss.gains) >= 60, `a loss paid ${JSON.stringify(loss.gains)}, record went 560 -> ${loss.career?.xp}`);
  check(loss.lit === 0, 'fireworks for a defeat');

  // A timed challenge counts time fought, not time on the clock (#73)
  {
    const p = await b.newPage();
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/i.test(new URL(r.url()).hostname) ? r.abort() : r.continue());
    await p.setViewport({ width: 1200, height: 760 });
    await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low'); });
    await p.goto(BASE + '?seed=4242', { waitUntil: 'load', timeout: 60000 });
    const press = (t, where) => p.waitForFunction((t, w) => { const el = [...document.querySelectorAll(w + ' button')].find(x => x.textContent.trim().startsWith(t)); el?.click(); return !!el; }, { timeout: 60000 }, t, where);
    await press('Blitzkrieg', 'body');
    await p.waitForFunction(() => window.__ewDebug?.tickCount > 5, { timeout: 60000 });
    await press('Pause', '[data-testid="hud-header"]');
    await new Promise(r => setTimeout(r, 6000));
    const c = await p.evaluate(() => ({ left: Number(/(\d+)s/.exec(document.querySelector('[data-testid="challenge-chip"]').textContent)[1]), fought: __ewDebug.tickCount / 75 }));
    check(Math.abs(300 - c.fought - c.left) <= 2, `${c.fought.toFixed(1)}s fought and 6s paused leave ${c.left}s of a 300s challenge`);
    await p.close();
  }

  const hotseat = await battle({ cpu: 'off' });
  check(hotseat.career === null && hotseat.gains.length === 0, `hotseat filed ${JSON.stringify(hotseat.career)}`);
  await b.close();

  check(errors.length === 0, `page errors: ${errors.join(' | ')}`);
  console.log(JSON.stringify({ win: win.gains, medals: win.medals, promoted: win.promoted, lit: win.lit, comeback: back.medals, loss: loss.gains }));
  if (fails.length) { console.log('FAIL\n - ' + fails.join('\n - ')); process.exit(1); }
  console.log('PASS');
})().catch(e => { console.error(e); process.exit(1); });
