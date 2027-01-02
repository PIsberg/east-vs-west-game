/**
 * Headless e2e suite — runs every smoke test in this directory in sequence
 * against a dev server and reports a summary.
 *
 * Usage:
 *   npm run dev                       # in another terminal, port 3000
 *   node scripts/e2e/run-all.cjs      # all of them, one after the other
 *   node scripts/e2e/run-all.cjs smoke38 smoke47
 *
 * Against a frozen build, so that you can go on editing, and several at once:
 *   npx vite build --outDir <dir> && npx vite preview --outDir <dir> --port 3100
 *   node scripts/e2e/run-all.cjs --url=http://localhost:3100/east-vs-west-game/ --jobs=4
 * The tests in ALONE measure frame rates, sound or real time, or play with a real mouse, and always run by themselves.
 *
 * Requires `puppeteer-core` on the resolve path (intentionally not a game
 * dependency) and Edge at its standard Windows install path — each test
 * hardcodes both, mirroring scripts/balance-harness.js.
 *
 * Coverage: layout fit across viewports (smoke9), minimap rendering
 * (smoke10), hotkeys + stat tooltips (smoke12), viewport bracket + weather
 * forecast (smoke13), minimap click-to-pan + volume slider (smoke14),
 * FX auto-detection (smoke15), challenges incl. handicap + completion
 * (smoke16), unit movement — obstacle avoidance, houses off the road + APC deployment (smoke17),
 * suppression — fires, foot units only, wears off (smoke18), the Winter
 * frozen river — infantry cross the ice, armor doesn't, gunboats vetoed,
 * no rain (smoke19), vehicle wrecks — appear, cap, decay, despawn (smoke20),
 * Air Command rearm clock + AA interception actually downing a plane
 * (smoke21), determinism + loopback online play (smoke22/23), match point
 * and the defender's last-stand surge (smoke24), battle heroes tracked and
 * named on the victory screen (smoke25), the breakthrough burst, bigger for
 * a tank (smoke26), units readable in their team colour plus fireballs and
 * flames actually drawn (smoke27), the battlefield scoreboard and kill-streak
 * callouts (smoke28), no sim behind the menu (smoke29), War Cards: the deal,
 * the pick and what each card does (smoke30), the menu: nothing cut off,
 * and a newcomer gets an opponent (smoke31), box-select and the order panel
 * (smoke32), the service record, its medals and an end screen that can be
 * reached at every size (smoke33), the Daily Operation and Rematch returning to
 * the battle just fought (smoke34), hills, houses and the home view
 * (smoke35), no light appearing mid-battle (smoke36), counter-offensives and
 * escalating points (smoke37), the gold train and its clear track (smoke38),
 * the enemy commanders' portraits and radio (smoke39),
 * aircraft that fly nose first (smoke41), the buy panel's pictures and tips
 * and the slim header (smoke40), whom each unit beats and fears against what
 * the panel says (smoke42), Boot Camp from the menu to the medal (smoke43),
 * clicks and boxes that find the man you see (smoke44), hulls, turrets and
 * soldiers that face and do what they are doing, and the dead (smoke45),
 * driving a unit by hand (smoke46), headquarters and the closing shot (smoke47),
 * the animals, which run from the war and are no part of it (smoke48),
 * the weather one sees and hears (smoke49), the Volcano's lava, which nobody
 * fords and whoever falls into it burns (smoke50),
 * the forces of nature (smoke51), the two bosses (smoke52), the special
 * operations (smoke53), the endless battle (smoke54), the Moon, where men leap and
 * machines need a bridge (smoke55), the landmarks and what their fall does (smoke56),
 * the Long March from the menu to the capital (smoke57), what the picture costs:
 * nothing on pause, few draw calls, and the same war at 60, 144 and 240 Hz (smoke58),
 * how they fight: whom each gun picks, grenades, thrown tracks, a charge (smoke59),
 * the computer's assaults (smoke60), fire that travels on the wind, fuel dumps and
 * bolts in the water (smoke61), depots: arriving at the front, shut, cut off, blown
 * up (smoke62), the Iron Mole and the Storm Walker (smoke63), the eight War Cards of
 * "Ground and fire" (smoke64), what is picked in the menu reaching the battle (smoke65),
 * how men on foot move with an enemy near: cover, tanks, corners, elbow room (smoke66),
 * a hand in which every card is bad (smoke67), Capture the Flag (smoke68),
 * men on foot who move their legs and hold their guns (smoke69), the medic, the
 * engineer, the mortar crew and the paratroopers at their work (smoke70), what wheels,
 * tracks, guns and crews of the machines do and a mine that is dug in (smoke71), a gunboat that rides the river
 * and goes under, aircraft that lean where they go, never stand in the air and fall when they are hit, a drone that drops what hits (smoke72),
 * what stands and lies on the field: trees that sway, fall and burn, grass that
 * lies where a tank went, rocks that keep the marks of what hit them (smoke73), bridges that arch, lose planks, fall and are laid
 * again, houses with a man at a window for every man inside, which break where they
 * are hit and come down to a ruin, city blocks a giant tank drives through (smoke74),
 * crates that burst the way they are pushed, barrels that take off and craters
 * that are holes (smoke75), a river men wade through, ice that breaks under them and
 * shells that throw up water (smoke76), flags that go up and down with the capture, fly
 * down the wind and get shot to pieces (smoke77), gold mines at work (smoke78),
 * what lies at a depot and who takes it (smoke79), supply drops and who breaks them open (smoke80),
 * what the landmarks look like under fire and after it (smoke81),
 * hills with ledges one stands on, wheels that spin on the way up, stones that come down and a telescope for whoever holds the crown (smoke82),
 * the archipelago's coast: no hole in the land, straits that open into the sea, surf where the beach is (smoke83),
 * an online battle at the pace of a local one, on fast and slow machines (smoke84),
 * a railway with crossings whose bars say what the rules do, an engine that burns, and a line that is mended after a derailment (smoke85),
 * headquarters that lose stones where the enemy came through, with guards and doors (smoke86),
 * the Mammoth: two guns in turn, and a launcher that minds the sky meanwhile (smoke87),
 * the rocket launcher: six rockets one sees fly, a rack one can count, and nothing up close (smoke88),
 * tank obstacles: round a row, through a wall, and nobody but the enemy's vehicles held (smoke89),
 * upgrades: every step at its price, for those there and those to come, measured gun by gun (smoke90),
 * and the victory-screen battle timeline (timeline-test).
 *
 * Notes for writing new tests (hard-won):
 *  - Pin localStorage 'ewv-fx' to 'high' unless testing the auto-drop — the
 *    FX auto-detect remounts the 3D canvas ~7-10s into the first battle.
 *  - Non-spectate play is frame-locked: headless ~8fps x speed 8 is roughly
 *    realtime. Use window.__ewDebug.winTeam('WEST') to end matches.
 *  - __ewDebug.unitList and .typeStats are snapshot PROPERTIES, not functions.
 *  - To look at one unit on an empty field, start from field.cjs (as smoke70 does).
 *  - Count ticks, not seconds, and make several short calls into the page instead of one
 *    long one: with four tests at once a battle runs at a third of its speed.
 *  - A model lies as it was built until its first picture; draw one before you measure a joint.
 *  - Never screenshot while paused (the overlay darkens everything), and
 *    remember weather starts rolling ~10s in.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const opt = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')));
const names = process.argv.slice(2).filter(a => !a.startsWith('--')).map(a => a.replace(/\.cjs$/, ''));
const jobs = Math.max(1, Number(opt.jobs) || 1);
if (opt.url) process.env.EW_URL = opt.url;
const ALONE = ['smoke15', 'smoke17', 'smoke21', 'smoke23', 'smoke36', 'smoke39', 'smoke43'];
const all = fs.readdirSync(dir).filter(f => f.endsWith('.cjs') && f !== 'run-all.cjs' && f !== 'field.cjs').map(f => f.slice(0, -4)).sort();
const unknown = names.filter(n => !all.includes(n));
if (unknown.length) { console.log('no such test: ' + unknown.join(', ')); process.exit(1); }
const tests = names.length ? all.filter(t => names.includes(t)) : all;
let failed = 0;

const run = t => new Promise(done => {
  const t0 = Date.now(), p = spawn(process.execPath, [path.join(dir, t + '.cjs')], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', late = false;
  const timer = setTimeout(() => { late = true; p.kill(); }, 1800000); // smoke81 and smoke82 take eleven minutes alone, and more beside another one
  for (const s of [p.stdout, p.stderr]) s.on('data', d => { out += d; });
  p.on('close', code => {
    clearTimeout(timer);
    console.log(`${t.padEnd(16)} ${code === 0 ? 'PASS' : 'FAIL'}  ${Math.round((Date.now() - t0) / 1000)}s${late ? '  (half an hour and no end)' : ''}`);
    if (code !== 0) {
      failed++;
      // Edge's shutdown chatter would otherwise push the test's own message out
      const said = out.split('\n').filter(l => l.trim() && !/could not be terminated|no running instance of the task/.test(l)), faults = said.filter(l => l !== 'OK' && !l.startsWith('{'));
      console.log((faults.length ? faults.slice(-20) : said.slice(-6)).join('\n')); // a test of many parts can be red in the first of them
    }
    done();
  });
});

(async () => {
  const together = jobs > 1 ? tests.filter(t => !ALONE.includes(t)) : [];
  const queue = [...together];
  await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) await run(queue.shift()); }));
  for (const t of tests) if (!together.includes(t)) await run(t);
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();
