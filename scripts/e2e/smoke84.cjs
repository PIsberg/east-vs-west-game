/**
 * An online battle runs at the pace of a local one. Before this test:
 *   - A local battle counts frames, so a machine that draws 30 pictures a second fights at half
 *     the pace (on purpose: slow, not jerky). An online one went by the clock and always ran at
 *     75 ticks a second. On such a machine every online game felt sped up, 67 ticks a second
 *     against 37, and at 15 pictures a second 60 against 17.
 *
 * Now both count frames. Lockstep makes the faster machine wait for the slower one, so that one
 * sets the pace for both, but never below half of what it should be: nobody's old laptop brings
 * somebody else's battle to a crawl. A tab in the background gets no frames and goes by the clock.
 *
 * Nothing here waits for real time. Frames, clock and the engine's 100 ms timer are turned by hand
 * in both pages, so a busy machine measures the same as an idle one.
 */
const puppeteer = require('puppeteer-core');
const HOME = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';
const SECS = 4, FULL = 75;

// Runs in the page before anything else does
const clock = () => {
  const now = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window), every = window.setInterval.bind(window);
  const hand = window.hand = { on: false, t: 0, queue: new Map(), n: 1e6, timers: [] };
  performance.now = () => hand.on ? hand.t : now();
  window.requestAnimationFrame = f => { if (!hand.on) return raf(t => { if (hand.on) hand.queue.set(++hand.n, f); else f(t); }); hand.queue.set(++hand.n, f); return hand.n; };
  window.cancelAnimationFrame = id => { if (!hand.queue.delete(id)) caf(id); };
  window.setInterval = (f, ms, ...rest) => { if (ms !== 100) return every(f, ms, ...rest); const o = { f, due: 0, id: 0 }; hand.timers.push(o); return o.id = every(() => { if (!hand.on) f(); }, ms); };
  const clear = window.clearInterval.bind(window); window.clearInterval = id => { hand.timers = hand.timers.filter(o => o.id !== id); clear(id); };
  // From here on for good. What the browser had been asked for before comes in with its next picture
  hand.take = async () => { if (hand.on) return; hand.t = now(); for (const o of hand.timers) o.due = hand.t + 100; hand.on = true; for (let i = 0; i < 2; i++) await new Promise(r => raf(r)); };
  hand.turn = async (ms, picture) => {
    const to = hand.t + ms;
    for (const o of hand.timers) while (o.due <= to) { hand.t = Math.max(hand.t, o.due); o.due += 100; o.f(); }
    hand.t = to; if (picture) { const q = [...hand.queue.values()]; hand.queue.clear(); for (const f of q) f(hand.t); }
    await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); // what the other side sent, and React's work
  };
};

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000,
    args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
  });
  const errors = [], fails = [], out = {};
  const open = async query => {
    const p = await b.newPage(); p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: 480, height: 540 }); await p.setRequestInterception(true); p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(clock);
    await p.evaluateOnNewDocument(() => { for (const [k, v] of Object.entries({ 'ewv-fx': 'low', 'ewv-music': '0', 'ewv-hint-troopctl': '1', 'ewv-prefs': JSON.stringify({ v: 2, playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'DESERT' }) })) localStorage.setItem(k, v); });
    await p.goto(HOME + query, { waitUntil: 'domcontentloaded', timeout: 60000 }); return p;
  };
  // The tick it is at now. `__ewDebug.tickCount` is as old as the last look at the HUD; online fastForward is refused, but the scheduler knows which step is open
  const ticks = p => p.evaluate(() => { const s = window.__ewNet?.scheduler; return s ? (s.sentThrough - s.delaySteps) * s.stepTicks : __ewDebug.fastForward(0).tick; });
  // So many pictures a second on each page, 0 for one in the background. Ticks a second on each
  const pace = async (pages, fps) => {
    for (const p of pages) { await p.bringToFront(); await p.evaluate(() => hand.take()); }
    const due = pages.map(() => 0), go = async secs => { for (let t = 0; t < secs * 120; t++) for (let i = 0; i < pages.length; i++) { due[i] += 1000 / 120; const step = 1000 / (fps[i] || 20); if (due[i] >= step - 0.01) { await pages[i].evaluate((ms, pic) => hand.turn(ms, pic), due[i], fps[i] > 0); due[i] = 0; } } };
    await go(1.5); const from = []; for (const p of pages) from.push(await ticks(p)); await go(SECS); const to = []; for (const p of pages) to.push(await ticks(p));
    return to.map((v, i) => +((v - from[i]) / SECS).toFixed(1));
  };

  const alone = await open('?seed=7');
  await alone.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await alone.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
  await alone.waitForFunction(() => window.__ewDebug?.tickCount > 5, { timeout: 60000, polling: 200 });
  out.local60 = (await pace([alone], [60]))[0]; out.local30 = (await pace([alone], [30]))[0];
  await alone.close();

  const host = await open('?loop&netcode=EW-PACE&netauto&netrole=host'); await new Promise(r => setTimeout(r, 800));
  const guest = await open('?loop&netcode=EW-PACE&netauto&netrole=join'), both = [host, guest];
  for (const p of both) await p.waitForFunction(() => window.__ewDebug?.tickCount > 5, { timeout: 120000, polling: 200 });
  for (const [name, fps] of [['both60', [60, 60]], ['both30', [30, 30]], ['uneven', [60, 15]], ['hidden', [0, 60]]]) out[name] = await pace(both, fps);
  out.desync = (await Promise.all(both.map(p => p.evaluate(() => !!document.querySelector('[data-testid="desync-overlay"]'))))).some(Boolean);
  await b.close(); console.log(JSON.stringify(out));

  const near = (v, want, by) => Math.abs(v - want) <= by;
  if (!near(out.local60, FULL, 5) || !near(out.local30, FULL / 2, 4)) fails.push(`a local battle at 60 and 30 pictures a second: ${out.local60} and ${out.local30} ticks, expected 75 and 37.5`);
  for (const v of out.both60) if (!near(v, out.local60, 8)) fails.push(`60 pictures a second: ${v} ticks online, ${out.local60} alone`);
  for (const v of out.both30) if (!near(v, out.local30, 6)) fails.push(`30 pictures a second: ${v} ticks online, ${out.local30} alone`);
  if (Math.min(...out.uneven) < FULL / 2 - 5 || Math.max(...out.uneven) > FULL / 2 + 8) fails.push(`one draws 60 pictures a second and the other 15: ${out.uneven} ticks, expected half pace for both`);
  if (Math.min(...out.hidden) < FULL / 2 - 5) fails.push(`with the host's tab in the background the battle runs at ${out.hidden} ticks a second`);
  if (out.desync) fails.push('the two battles parted'); if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'OK'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL: ' + e.message); process.exit(1); });
