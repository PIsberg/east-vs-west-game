/**
 * Headless e2e suite — runs every smoke test in this directory in sequence
 * against a dev server and reports a summary.
 *
 * Usage:
 *   npm run dev                       # in another terminal, port 3000
 *   node scripts/e2e/run-all.cjs
 *
 * Requires `puppeteer-core` on the resolve path (intentionally not a game
 * dependency) and Edge at its standard Windows install path — each test
 * hardcodes both, mirroring scripts/balance-harness.js.
 *
 * Coverage: layout fit across viewports (smoke9), minimap rendering
 * (smoke10), hotkeys + stat tooltips (smoke12), viewport bracket + weather
 * forecast (smoke13), minimap click-to-pan + volume slider (smoke14),
 * FX auto-detection (smoke15), challenges incl. handicap + completion
 * (smoke16), unit movement — obstacle avoidance + APC deployment (smoke17),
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
 * driving a unit by hand (smoke46),
 * and the victory-screen battle timeline (timeline-test).
 *
 * Notes for writing new tests (hard-won):
 *  - Pin localStorage 'ewv-fx' to 'high' unless testing the auto-drop — the
 *    FX auto-detect remounts the 3D canvas ~7-10s into the first battle.
 *  - Non-spectate play is frame-locked: headless ~8fps x speed 8 is roughly
 *    realtime. Use window.__ewDebug.winTeam('WEST') to end matches.
 *  - __ewDebug.unitList and .typeStats are snapshot PROPERTIES, not functions.
 *  - Never screenshot while paused (the overlay darkens everything), and
 *    remember weather starts rolling ~10s in.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const tests = fs.readdirSync(dir).filter(f => f.endsWith('.cjs') && f !== 'run-all.cjs').sort();
let failed = 0;

for (const t of tests) {
  process.stdout.write(`${t.padEnd(20)} `);
  try {
    execFileSync(process.execPath, [path.join(dir, t)], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 600000 });
    console.log('PASS');
  } catch (e) {
    failed++;
    // Edge's shutdown chatter would otherwise push the test's own message out
    const out = ((e.stdout?.toString() || '') + (e.stderr?.toString() || '')).split('\n')
      .filter(l => l.trim() && !/could not be terminated|no running instance of the task/.test(l)).join('\n');
    console.log('FAIL');
    console.log(out.split('\n').slice(-6).join('\n'));
  }
}

console.log(`\n${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
