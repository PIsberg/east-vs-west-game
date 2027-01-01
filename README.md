# East vs West 3D

A real-time tug-of-war strategy game inspired by the classic Commodore Amiga title **[North & South](https://en.wikipedia.org/wiki/North_%26_South_(video_game))** (Infogrames, 1989). Command the West or East team, deploy units, and push to the enemy edge to claim victory! Available online here: https://pisberg.github.io/east-vs-west-game/

Play solo against the computer (**Easy / Normal / Hard / Brutal** — the hard AI counter-picks your army, saves up for tanks and helicopters and maneuvers its forces), two-player hotseat on one keyboard, or **online 1v1** — one player hosts and shares a short room code, the other joins (peer-to-peer, no accounts or install). Seven battlefields, four ways to win (**Points**, **Base HP**, **Flags** and **Capture the Flag**).

![Battle on the countryside map: both armies meet at the bridges, the gold train is coming, and the sheep would rather be elsewhere](docs/screenshot-battle.png)

![The same war from behind the turret of a tank, driven by hand, in a thunderstorm](docs/screenshot-driver.png)

See [CHANGELOG.md](CHANGELOG.md) for what's new.

## 🎮 How to Play

### Objective
The first team to reach **100 Points** wins.
- **Tanks** score **3 Points**, a **Mammoth** scores **6**.
- **All other units** score **1 Point**, and so does every man still riding along.
- An **APC** puts its three riflemen down by mid-field at the latest. The vehicle and each of them score a point, so a whole load that gets through brings in **4 Points**.
- Points are scored by units reaching the far edge of the map. Every score lands with a team-colored burst on the line and a bugle call; a tank's 3-point run gets the bigger one.

That is **Points**, one of four ways to win; the menu has the others under **Win by**:
- **Base HP**: breakthroughs wear down the enemy base, and the first one at 0 loses.
- **Flags**: nine flags on the field. Stand on one alone and it is yours; most of them after four minutes win.
- **Capture** (Capture the Flag): each side's flag stands in front of its own base. A man on foot takes the enemy's by touching it and carries it to his own stand. Three of them win, or the most after six minutes; at a tie the next one decides. Riflemen, flamers, special forces and paratroopers who advance near a flag go for it by themselves, five at a time. The carrier turns for home whatever his orders are, a little slower than usual, takes no lift and hides in no house, and every gun prefers him. If he falls, the flag lies there: his friends can take it on, its own side brings it back by touching it, and after 20 seconds it goes home by itself. Whoever loses a flag strikes back at once with a barrage and a battle group.

### Resources
- **Money** generates automatically over time.
- **Supply Drops**: Every 12 to 24 seconds a parcel comes down over the midfield. The first team to step into its ring claims it: a strongbox with **$150** (yellow smoke), a case of rifles and the **veteran squad** to go with it (violet), or a **dressing chest** that heals your whole army (green). It lies there for 17 seconds, and the smoke gets thin towards the end.
- **Depots**: Supplies come up to every flag you hold, one load every 6 seconds, and your **men, jeeps and trucks arrive there** instead of at your edge, one purchase a load, with full pouches: for 10 seconds they walk 25% faster and reload 45% faster, as under the Rally Horn. The wounded mend beside an open one, as they do at home. The upper post fills up to 5 loads on your own side, the centre to 4, their post to 2. An enemy beside a flag shuts its depot (a net over the goods, a red lamp on the mast), an enemy flag behind it cuts it off (amber), and a missile, two shells or a fire blow it up with everybody near: the more lies there, the bigger the bang. **Arrive** beside the lanes says where the next purchase turns up and lets you choose your own edge; the lane buttons pick the depot. Tanks and guns start at home. Switch it off with **Depots** on the menu; the Special Operations, the challenges, Flags, Endless and the Long March are played without.
- **Refunds**: Units that successfully reach the enemy edge refund 50% of their deployment cost. A squad is one purchase, so each of its men brings back his share.

### War Cards
Three times a battle both sides are dealt three cards and keep one for the rest of the match. The first two deals are army-wide upgrades (four-man squads, +25% machine HP, crews that bail out, faster strikes, cash now). The last one brings the **legends**: the Colossus super-tank, a gunship on patrol, artillery that never stops, an airship, a drilling machine or a walker that throws lightning; three of those six are dealt.
- The deck has 21 ordinary cards. Some change how you fight and not only how hard: with the **Quartermaster** tanks arrive at your depots, **Incendiaries** make every wood a weapon, a **Storm Front** brings a storm whose lightning finds only the enemy, a **Minefield** goes down across the middle, and the **Militia** turns out when they break through.
- A card that would be a blank is not dealt: no Quartermaster without depots, no fire and no storm on the Moon.
- Click a card or press **Q / W / E** (in hotseat, East uses **U / I / O**). The battle keeps running while you choose.
- A hand you leave unanswered is settled by the next deal, on its first card.
- The chips under the scoreboard show what each side has in play. Hover one to read it.
- **Hard choices.** Twice a battle, between the good hands, all three cards on the table are bad, for both sides, and you keep one. They hurt in different places, so look at your army and your purse first: **Sabotage** takes a quarter of the health of every machine you have or buy and means little if you fight with riflemen, **Desertion** sends every third man home, a **War Levy** takes $400 even if you have to owe it, and what breakthroughs pay back, **Mined Roads** put enemy mines in your half and go on doing so, and there are ten more. You have 15 seconds; after that the first card is yours. The computer looks at what it has and takes what hurts it least, except on Easy, where it shuts its eyes.
- Turn the whole thing off with **Cards ON/OFF** on the menu. Challenges are always played without cards; online, the host decides.

### Upgrades
For money you make one kind of unit better for the rest of the battle: those already in the field, those in lorries and houses, and everyone you buy after that. Press **Upgrade** at the top of your panel and the cards sell upgrades instead of units; **Shift** and a number key does it without switching.
- Everything you can buy has **three steps**, each with a name and an effect, and the tip on the card lists them. Most get armor (+30% health), then better rounds (+25% damage), then drill or a new engine (faster reloading, more speed). Others get what suits them: a wider and longer smoke screen, longer rows of tank obstacles, a medic who heals more, supplies for whoever gets out of a lorry, Air Command ready sooner after a strike, shelters that keep your own alive under your own nuke.
- The dearer the unit, the dearer the step: $55, $75 and $95 for riflemen, $95, $135 and $170 for tanks, $170, $240 and $305 for the Mammoth. It pays if you go on building that kind, and not if you change your mind.
- You see it: armor plates, then a heavier muzzle with a gold ring, then exhausts on the machines or shin guards on the men, and one golden chevron at its feet per step, on both sides.
- The computer upgrades what it builds most of, except on Easy. On the Long March upgrades stay with your column, and the road map lists them. Boot Camp has none.

### Special Operations
Ten battles with an order of their own, on the menu beside the Grand Campaign. You play the West. Nobody commands the East: it comes in waves, behind a barrage that shells whoever waits at its edge, and everything that breaks through damages your headquarters. A clear field brings the next wave sooner. Each operation has three stars; two are open from the start, and every one you win opens another.

| Operation | The order | What makes it hard |
| --- | --- | --- |
| **Hold the Line** (Countryside) | Beat back seven waves | They come on every lane, and one of them comes in fog |
| **The Great Train Robbery** (Winter) | Lift $700 off the trains in five minutes | Only men on foot carry gold, and the trains have guards |
| **Worm Sign** (Desert) | Bring two of four trucks across | An ambush on the road, raiders from the dunes, and a sandworm that hears trucks |
| **The Beast of Steel** (Urban) | Destroy the Leviathan | It drives through houses |
| **Night of the Zeppelins** (Islands) | Bring down four airships | Rain hides them, and the army below needs an answer too |
| **One Flag, One Hill** (Countryside) | Hold the middle flag for 150 seconds in all | It is the one place they all go |
| **High Water** (Countryside) | Stop a column of thirteen tanks and carriers | Hardly anything you can buy will. The dam upstream will, once, if you break it shortly before they are at the bridges |
| **Into the Caldera** (Volcano) | Silence three heavy guns in seven minutes | Smoke grounds your planes, and only three crossings lead over the lava |
| **Lift-off** (The Moon) | Keep the last rocket standing for four and a half minutes | Their guns shoot at it as soon as they can reach it |
| **Legends of War** (Winter) | Survive eight waves, an airship and a battleship | In the end both come at once |

There are no nukes, war cards or gold trains in them, except where the order is about a train. All ten won earns a medal. In High Water and Lift-off the landmark is what it is about; the others have none.

#### Endless
Under the ten operations is one without a last wave, on any of the seven battlefields and on new ground every time. The panel says what comes next, so you can buy the answer to it.
- Every wave is dearer than the one before. From the fifteenth on they compound, so every run ends.
- Every fifth wave is a boss, one of the four, in an order that is new every time; from the fifteenth wave on they come in pairs. After it, 4 points of the headquarters are repaired.
- After every third wave you are dealt a hand of **War Cards**, for as long as there are cards left. Every third hand is legends.
- You are paid by the wave ($74 with the second, $14 more with each after it), so clearing the field quickly costs you nothing.
- Your best wave is kept for each battlefield. A run counts for XP, and does not break a row of wins.

### The Long March
Eight stages to their capital, on the menu beside the Special Operations. You choose the road: every stop shows the ground, who holds it and what is hard about it, and leads on to two others. Battles are fought like Special Operations, in waves. What makes it a march is what comes along:
- **Your army.** Whoever survives a battle marches into the next, with the rank he has earned. So does whoever crosses their edge of the field; he is not paid for, he has gone ahead. An army has 18 places, a machine takes three of them and a man one. When there are too many, the best march on. Bunkers, Tesla coils, boats and mines stay where they are.
- **One headquarters.** It starts with 24 points and is only repaired where you are told so. A battle costs 12 of them at most: then the column falls back with whoever got away, without spoils, to where the road forks, and has to win there or go another way, against an enemy who has bled as well (20% fewer in the next battle). When the headquarters is gone, the march is over.
- **War Cards.** After every battle you choose one of three things: cards, money, repairs or men. A card is in play from the start of every battle that follows, so a War Chest is $400 each time.
- **The road.** A **?** is something on the road, with a choice to make and the price said before you make it. A **depot** repairs, drills or recruits. A skull is a **hard road**: a fourth wave, one more thing against you, and a legend for whoever wins it. The gatekeeper waits halfway, with a boss, and the road map says which.

- **Oaths.** Before the first step you can swear up to seven: every enemy 15% stronger, waves 8 seconds sooner, a headquarters of 14 points instead of 24, no money carried from one battle to the next, an army of 12 places instead of 18, two things to choose from after a battle instead of three, no falling back. They hold to the end. The menu keeps the most oaths you took the capital under, and three earn a medal.

You pick one of three companies to start with. A march is saved after every step, so you can close the page and go on another day. Landmarks and forces of nature are on.

### Bosses
Two machines nobody can buy. A headline announces them, a health bar under the scoreboard shows what is left, and at two thirds and one third of it something breaks: guns fall silent, fires start.

| Boss | What it does | What to do about it |
| --- | --- | --- |
| **Leviathan** (3200 HP, 25 points if it gets through) | Shells whatever stands thickest, rakes the rest with machine guns, shoots at aircraft and drives over everything in its way. On fire, it speeds up | A line of tanks on **Hold**, shooting together. Hits from behind do 2.8 times what they do in front |
| **Zeppelin** (4800 HP, 15 points) | Drifts over your troops and bombs them. Only what flies or shoots at aircraft can reach it | Anti-air, fighters, helicopters. Keep everybody else spread out, and out from under it once it burns |
| **Iron Mole** (2100 HP, 15 points) | Digs in where nothing reaches it and comes up under your thickest crowd, with three riflemen on board. A ring shows where, a second and a half ahead | Spread out and leave the ring. Hit it while it is up, best in the back. Half dead it brings no more men, and with a broken drill it stays up |
| **Storm Walker** (3200 HP, 20 points) | Steps over rivers and houses. Its coil charges for four seconds, and the bolt then jumps from man to man, seven at most, further in the rain and in water | Spread out and bring tanks. Once it has struck, the coil is dark for three and a half seconds: it stands still and takes three times as much |

Whoever brings one down collects $400 (for the Mole $350) and has two seconds to get clear before it blows up. You meet them through the War Cards, in Endless and on the Long March, and the first two in three of the Special Operations. The bar at the top says what they are up to: underground, charging, coil dark.

### Forces of Nature
From 75 seconds on, and every minute and a half or so after that, the battlefield itself takes a hand. You get 8 seconds of warning, it is on nobody's side, and there is an answer to each of them. The computer's units heed the warning, the better the higher its level; yours do what you tell them, so use **Hold** and **Fall Back**.

| Map | What comes | What to do about it |
| --- | --- | --- |
| Countryside | **Twister**: throws men about, flattens trees and houses, takes aircraft down | The small rings show its way for the next few seconds. Be elsewhere |
| Urban | **Gas main**: nine marks along a street go up one after the other, with craters | Get off the marks, the fuse runs from one end to the other |
| Desert | **Sandworm**: hunts the biggest crowd that moves, and comes up ahead of it | It hears nothing that stands still, and cannot get at you on a hill or beside a rock |
| Archipelago | **Kraken**: settles beside the busiest bridge and takes it apart | Shoot it. Whoever did more of that when it leaves collects $300 |
| Winter | **Avalanche**: a slope 190 wide comes down; whoever it catches loses half his health and is stuck in the snow for 7 seconds (vehicles: a fifth, and 4.5) | Clear the striped corridor, then shoot those who did not |
| Volcano | **Eruption**: 14 lava bombs, each with a ring on the ground two seconds ahead, and burning ground after it | Stop short of a ring, and walk round what glows |
| The Moon | **Solar flare**: for 8 seconds every engine in the sun stops, guns and all, and no strike aircraft or missile starts; Tesla coils reload twice as fast | Drive into the blue shade behind a hill, a rock or a dome. Men on foot carry on |

Turn them off with **Nature** on the menu. Challenges and Boot Camp are always played without; online, the host decides.

### Landmarks
Every battlefield has one thing that is worth more broken than whole. It belongs to nobody, either side can bring it down, and it goes down once. The panel in the top left corner names it and says what is left of it; the yellow diamond on the minimap shows where it stands. They show it by themselves as well: every stone that is shot out of the dam leaves a hole the water comes through, the tower leans the way it will fall, the refinery burns in more and more places while its flare grows, the ship lists towards whoever shoots at her most, and the gate of the lava sluice sags. Once it is shut, its glow says how long the crust will last. And where a burning drum of the depot lies, it is about to go off.

| Map | What stands there | What happens when it falls |
| --- | --- | --- |
| Countryside | **Dam** | A flood runs down the river, takes the bridges, and drags away whoever comes within 26 of its banks for as long as it runs. Six seconds later the bed is dry for good, and tanks cross anywhere. On fields without a river there is a **fuel depot**: everybody within 165 is thrown off his feet, and then its nine drums go off one after the other, where you see them lie burning |
| Urban | **Wall tower** | It falls towards the side that did not bring it down, 185 long. Its rubble is a way through the wall that nobody can blow up |
| Desert | **Refinery** | The ground around it burns for 40 seconds, under black smoke no gun sees through |
| Archipelago | **Ammunition ship** | The blast wave breaks every bridge on the map |
| Winter | **The ice itself** | Missiles, bombs and shells break it under whoever is on it: a third of his health and 1.8 seconds in the water. The hole freezes over after 50 seconds |
| Volcano | **Lava sluice** | The lava runs off and leaves a crust that carries everybody for 45 seconds. It cracks 8 seconds before the lava is back |
| The Moon | **Rocket on its pad** | Everybody within 165 is thrown off his feet, and up there that is a long way. Nine burning drums go off after it, one at a time |

Click it, or press **Open fire** in the panel, and your tanks, artillery, mortars and gunboats shoot at it as soon as it is in reach, before anything else; everybody else does when there is nothing better to shoot at. Click again to call them off. Missiles, air strikes and C4 count double. Stray shells do a quarter, so it does not fall by accident. The computer weighs up who would be caught and does the same, from Normal on.

Challenges, Endless, Boot Camp, Flags and most Special Operations are played without landmarks; the Long March has them.

### 🕹️ Controls

#### Take the wheel
- Press **F** (or **Drive** in the battlefield's corner) and you sit in one of your own units: the one you selected, or your best one at the front. The camera drops in behind it and the rest of your army fights on by its orders.
- **W A S D** drive, the **mouse** looks and aims, the **left button** fires. **Space** is the unit's special (tank Overdrive, engineer C4, Charge for men with a rifle or a flamethrower), **Tab** takes the next unit, **F** or **Esc** climbs out.
- A driven unit is quicker, reloads faster, reaches a little further and takes 40% less damage. Your gun hits what is in the crosshair; artillery and mortars drop their shell where you look. Stop a soldier behind a rock, tree or wreck and he is in cover.
- Buy as usual while you drive. An armed strike comes down where the crosshair points, and a War Card is picked with **Z**, **X** or **C**.
- On a touch screen the left thumb drives, the right one aims, and the red button fires. It works online too.

#### Mouse
- **Click Unit Buttons** (Left/Right side) to spawn units.
- **Click Terrain**: Inspect terrain or targeting (for airstrikes).
- **Camera**: Hold the right mouse button and drag to swing the view (one finger on a touch screen; locked to the front 180°), scroll/pinch to zoom — or use the **◀ ▶ + − ⌂ buttons** in the battlefield's corner (hold to keep moving, ⌂ resets the view).
- **Click an Enemy Unit**: Your army focus-fires it for 6 seconds. Left alone, every gun picks for itself: the nearest enemy first, unless a little further off there is one the shot does more to.
- **Orders** (per side): Advance / Hold / Fall Back stances.
- **Troop Control**: Click one of **your own units**, or right beside it, to select it (squad-spawned infantry selects as a squad); **double-click to select every unit of that type**, or **drag a box** round several. An order panel appears: **⚔ Attack / ⛨ Hold / ⏪ Fall Back / Follow Team**. Per-unit orders override the team stance; a colored dot above each unit shows its personal order. Click open ground or press Esc to deselect.
- **Charge!** (in the order panel, for riflemen, special forces, paratroopers and flamers; **Space** when you drive one): for three seconds they leave cover and foxholes and run at the nearest enemy, 1.7 times as fast, each with a grenade in hand. Fire does not pin them, but nothing shields them either, and it takes 24 seconds until they can do it again. It is a matter of numbers: measured over 12 fights each, twelve riflemen charging a tank killed it and lost two or three men, walking up to it they killed it half the time and lost six. Six men charging a tank are six dead men.
- **Command bar** (centered under the battlefield): **Economy upgrades** (3 levels, +25% income each — invest early or field units now) and the **Rally Horn** ($150: +45% fire rate & +25% speed for 8 seconds, long cooldown — time it with a push).
- **Match point and the last stand**: when a side gets to 85 points (or knocks the enemy base down to 15%), the game calls MATCH POINT, the march switches to its tension layer, and the side about to lose gets a free 12-second rally surge. It fires once per side per match and costs no money or rally cooldown, so the leader has to finish through one last counter-punch.
- **Weather**: rain, storms, fog and snow roll in over the field. They cost range and speed, lightning hits whoever stands under it, and you see and hear all of it: puddles, thunder, grey rivers.
- **Wildlife**: sheep, deer, camels, pigs and a flock of birds on each map, which scatter from the fighting and come back when it is quiet. Nobody can hit them.
- **Headquarters**: each side's stands just behind its own edge. Every enemy who gets through knocks stones out of it, every quarter of a win takes a whole part of it down, and the battle ends with the loser's going up (any key skips the closing shot).
- **Assaults**: a computer on Normal or above no longer feeds its army in one by one. About once a minute (Hard: every 36 seconds, Brutal: every 28) it looks for the lane where you are thinnest, says over the radio and in a headline where it is going to attack, gathers its riflemen, special forces, flamers, tanks, APCs and jeeps there for eight seconds and sends them in together, charging. Those eight seconds are yours: dig in there, shell the crowd while it stands about, or strike where it came from. Bring it down to three in ten and the assault is beaten off. Easy never does it, and there are none in Flags, the Special Operations and the Long March.
- **Counter-offensives**: at 25, 50 and 75 points against you (or that much of your base gone) your reserves go in for free: a barrage on whoever stands in your half, then three tanks, anti-air, a jeep, a medic and nine riflemen together, with 12 seconds of rally. Not if you are within 10 points of the leader. The faint notches on the score bars show where they come. Both sides get them.
- **Commanders with faces**: the General Staff, Ironclad Ivan, Aviator Anna, Shadow Kenji and Fortress Frederick each have a portrait, a voice of their own on the radio and an opinion about how the battle is going. Click the radio to hush them, or switch it off in the menu.
- **The Gold Train**: every minute and a half or so a train whistles and rolls through the front with $360 in three open wagons. Riflemen, medics, anyone on foot near a wagon lifts $20 at a time. A mine on the rails derails it at once, and so does enough heavy fire: what is left spills on the ground for whoever fetches it. It is also a moving wall that stops flat fire. Units wait at the line while it passes: where a road crosses it, the bars come down. The signal that goes up shows which end it comes from, and smoke from the engine means it will not take much more.
- **Escalation**: breakthroughs count double after 3:00 on the scoreboard clock and triple after 6:00, so a late lead is never safe. Challenges and Flags are played without counter-offensives and escalation; in Capture the Flag a lost flag brings the counter-offensive.
- **Battle heroes**: every side's top-scoring single unit is tracked all match. Reaching ACE (rank 3, 12 kills) is announced in the battle feed, and the victory screen names each side's hero with its rank, kill count and whether it survived.
- **Hand grenades**: riflemen, special forces and paratroopers throw one, over everybody's heads, at men in cover or a foxhole, at three or more standing together, at a bunker and at a house the enemy holds. It takes a throw's distance (two or three lengths of a tank) and nine seconds until the next one. Spread your men out, or keep the others at rifle range.
- **Thrown tracks**: a heavy hit (a tank shell, a sniper's round) in the side or the back of a vehicle can knock a track off. It stands leaning for five seconds, still shooting, and an **Engineer** beside it has it moving again at once. Hits on the front plate never do it, so go round a tank, and keep yours pointed at the enemy.
- **Field Repairs**: Wounded units heal slowly near their own edge when out of combat — pull damaged veterans back with **Fall Back** instead of feeding kills to the enemy.
- **Battle Feed**: Key events (big-unit kills, bridges, supply drops, capture point, nukes) scroll by in the lower-left corner.
- **Sound & Music**: Toggle SFX mute and the procedural battle-march from the top bar; settings and your menu choices (map, side, CPU level, win mode) are remembered between visits.
- **Minimap** (top-right of the battlefield): live unit dots, capture rings and the camera's current view — **click it to jump the camera** anywhere.
- **Capture Points**: the center flag grants **+50% income**; two smaller flank posts add **+12% each** — spread your lanes to hold them. How high the flag hangs tells how far the capture has got: it has to come down before yours goes up. Two gold mines pay **+25%** each, and you can see from afar whether one is being worked.
- **Daily Operation** (splash screen): one battle a day, the same for everyone, with two twists that apply to both sides. Up to three stars: win, win inside eight minutes, keep the enemy under half of the way. Always against a Normal CPU, playing West. It changes at midnight UTC.
- **Boot Camp** (splash screen): a drill sergeant teaches the game in eight orders on a real battlefield: buy, command, look around, take the flag, stop a tank, call the air force, take the wheel, break through. Every order can be skipped. It pays a medal and 75 XP once.
- **Service record** (splash screen): battles against the CPU or an online opponent earn XP toward 12 ranks and 19 medals. Hover a medal to see how to earn it. The record is kept in your browser.
- **Challenges** (splash screen): six preset missions with handicaps, time limits and unit restrictions; completions earn permanent badges. Recent battle results also show on the splash.
- **Shortcuts & Access**: number keys **1–0** buy your core units, **P** pauses; **FX** toggles low-graphics for weak devices (auto-detected too); **CB** recolors East to amber for colorblind players.
- **Buying**: Click a unit's card. Rest the mouse on it to read what it is for, whom it beats and whom it fears.
- **Mobile**: Play on your phone in **landscape** — the layout switches to a compact battle view (slim header, scrollable unit panels) and the field manual is tucked behind the **Manual** button in the top bar (toggleable on desktop too). Portrait shows a rotate prompt.

#### Keyboard Shortcuts
- **Take the wheel / climb out**: `F`
- **West Team (Left)**: `1` - `0`, `-`, `=`
- **East Team (Right)**: `F12` - `F1`

---

## 🎖️ Units & Strengths

### Infantry
| Unit | Role | Weakness |
| :--- | :--- | :--- |
| **Squad** | Basic grunts. Cheap & swarmable. Up close they throw hand grenades. | Helicopters, Special Forces, Flamers. |
| **Sniper** | **Long Range** specialist. High damage, slow reload. 30% Miss chance. Told to hold among trees he fades into them, and nobody can aim at him until he shoots. | Swarms, APCs, Tesla. |
| **Special Forces** | Hero unit. A minigun fired from the hip, fed from the drum on his back, and hand grenades. | Helicopters, Tanks, Tesla. |
| **Flamer** | Short-range cone of fire that ignores cover and burns garrisons out of houses. | Tanks, Special Forces. |
| **Medic** | Heals nearby wounded troops. Unarmed. | Everything that shoots. |
| **P. Mine** | Hidden trap. Explodes on contact. | Engineers, Luck. |
| **Engineer** | Detects & defuses enemy mines, cuts up their tank obstacles, repairs bridges, welds damaged vehicles & bunkers back to health anywhere on the map, and puts a thrown track back on. Unarmed. | Everything that shoots. |
| **Mortar** | Indirect splash fire at long range. Stops to shoot. | Any vehicle that reaches it. |

### Vehicles
| Unit | Role | Weakness |
| :--- | :--- | :--- |
| **Jeep** | **Fast recon**. Rapid MG, races ahead of the column. Has **one seat** — it will pick up a foot soldier in your half and run him to the front (the quickest way to get a slow Engineer to the armor that needs him). | Helicopters, Tanks, Mines. |
| **Truck** | **Troop transport**. Scoops up 6 foot soldiers in your half, delivers them to the front. Unarmed; survivors bail out if it dies. | Everything. |
| **Tank** | **Heavy Armor**. High HP & Damage. The backbone of any push. Each side builds its own. | Helicopters, Drones, Anti-Tank Mines. |
| **Mammoth** | **The biggest thing money can buy.** Two guns that fire in turn, more than twice the armor of a tank, and a launcher on the roof that shoots at aircraft by itself, two missiles at a time, while the guns go on with what is on the ground. Slow. Worth 6 points across the line. | Drones in numbers, Anti-Tank Mines, Missile strikes. |
| **Tesla** | Chain-lightning vehicle. The bolt jumps through up to six men, ignores vehicles entirely. | Tanks, Jeeps, Helicopters. |
| **APC** | Armored fighting vehicle with 3 riflemen aboard. They get out when an enemy is near, when it is badly hit, or at mid-field. Worth 4 points if everybody gets through. | Helicopters, Mines. |
| **Artillery** | **Siege Unit**. Massive range & Splash damage. Stationary when firing. | Tanks, APCs, Special Forces up close. |
| **Rocket Launcher** | Six rockets, one after the other, high over everybody's head. You see each of them fly and count in the rack how many are left. Lands them on the thickest knot of enemies: deadly for whoever stands still, and it aims ahead of whoever walks. Cannot hit anything closer than 120, and drives away from it instead. | Tanks, Jeeps, Helicopters, anybody who gets close. |
| **Anti-Air** | **Air Defense**. Essential vs Drones & Helicopters. | Tanks, Jeeps, Infantry. |
| **T. Mine** | Anti-Tank trap. High damage massive explosion. | Infantry (trigger radius). |
| **Obstacle** | A row of three, in your own half: steel hedgehogs for West, concrete teeth for East. Enemy vehicles go round the row if there is a way round, and push through if there is none (a tank in 3 seconds, a jeep in 5). Your own vehicles and everybody on foot walk past. Infantry takes cover behind them. At most 12 pieces at a time. | Shells, rockets, missiles, Engineers, the Mammoth. |
| **Bunker** | Static strongpoint placed anywhere on your half. | Artillery, being bypassed. |
| **Gunboat** | Naval gun platform — station it on a river or channel to guard the crossings. | Artillery, aircraft. |

### Air Support
| Unit | Role | Note |
| :--- | :--- | :--- |
| **Helicopter** | **Flying Gunship**. Hovers at range. Attacks Ground & Air. | Anti-Air (AA), Fighters. |
| **Fighter** | **Air superiority jet**. Hunts enemy aircraft, strafes ground. | Anti-Air (AA), massed rifles, Snipers. |
| **Drone** | **Bomber**. Finds a target by itself, hangs over it and drops one bomb after another. | Fighters, Anti-Air (AA), Helicopters. |
| **Airstrike** | **Napalm Run**. Burns a wide area over time. | Cooldown/Money. |
| **Paratroopers** | **Deep Strike**. Drop squad behind enemy lines. | Vulnerable while falling. |
| **Missile** | **Precision Strike**. High damage to single point. | - |
| **Smoke** | **Concealment**. Blocks targeting into/out of the cloud (~13s). Counters snipers & artillery. | Close assaults, Air units. |
| **Cruise Missile** | Sea-launched from beyond the map edge. Flies in low, big warhead. | Cost. |
| **Gunship** | Heavy flyover: rakes the target zone with a burst-fire strafing run. | Anti-Air (AA). |
| **Satellite Laser** | Orbital beam: red designator, then a sustained burn that melts a zone. | Cost, telegraphed. |
| **Nuke** | **Mass Destruction**. Huge area damage. Friendly Fire Enabled! | Use with caution! |

---

## 🌍 Terrain & Tactics
- **Entrenchment**: Foot soldiers that hold still under **Hold** orders dig in after ~6 seconds — a foxhole with sandbags appears and they take **45% less direct fire** until they move. Explosive weapons ignore foxholes.

- **Hills**: Units on hills get **+30% Range** and **-20% Reload Time**. Key for artillery. Getting up there is slow, worst on wheels. A telescope in a side's colours on the crown means somebody is up there, and where he looks is where the nearest enemy is.
- **Cover (trees, rocks, wrecks, craters, house corners)**: with an enemy near, men on foot run to the nearest of them and stand on the side away from him, which takes **60%** off what hits them. They shift round it when he does, take turns to move on, and leave it when it burns. Under **Hold** they only go a few steps for it.
- **Behind a tank**: up to four men walk behind a tank and three behind an APC, and what is shot at them hits the hull. Send armor and infantry up the same lane together.
- **Elbow room**: men who stand in a bunch open out into a line when an enemy is near, so a shell or a grenade finds fewer of them.
- **River**: Slows down infantry, who wade through it up to their hips. Vehicles MUST use bridges to cross.
- **Bridges are destructible**: Artillery, missiles and mines collapse them — vehicles are blocked until the bridge is repaired (infantry can wade, slowly). A broken bridge shows a bobbing wrench marker: build an **Engineer** and he'll walk there and reopen it in seconds. Left alone, bridges slowly self-repair (~1 minute), so the front never stalls forever. How many planks are missing tells how much a bridge has left, and one that burns has about a third.
- **Rocks**: cover for one side at a time, and it shows. Whatever is meant for the man behind chips them, shells knock pieces out, but only something as big as the Leviathan gets rid of one
- **Houses you can hold**: every map has a few of them in the contested middle, with a counter over the roof. Riflemen, snipers, special forces and paratroopers who reach one move in; nobody can hit them in there, and up to six of them shoot from the windows. There is a man at a window for every man inside, so look before you walk past. Shells, grenades and flamers wear the house down, not the men: twice on the way it throws everybody out and is anybody's again, and at the end it comes down. The ruin still holds half as many, until it is shot to dust.
- **Water Disadvantage**: Units wading in the river (not on bridge) have **-60% Range**.
- **Volcano map — a river of lava**: Nobody fords it, on foot or on tracks, so the three crossings are the battle. The two iron bridges can be shot from under a column, and whoever is on one goes into the lava with it. The arch of rock in the middle grew there and stays. Paratroopers dropped too close burn, gunboats do not float on it, and instead of rain there are ash clouds that cut everybody's sight. The railway comes out of a tunnel in the mountain.
- **The Moon — no air and a sixth of the weight**: A chasm splits the field from end to end. Men take a run and leap it wherever they stand; machines need one of the two bridges, and a tank whose bridge is shot from under it is gone. Artillery and mortars throw 35% further. Nothing that needs air is for sale: no helicopters, drones, gunships, paratroopers, flame, napalm or smoke (the fighter is a rocket and flies). The old craters are cover. When meteors are announced, rings on the ground show where each one will hit about a second later.
- **Winter map — frozen river**: The channel is iced over. Infantry walk **straight across the ice anywhere** (slowed, and caught in the open), while vehicles still funnel over the bridges — hold the crossings or get flanked over the ice. Where a missile has broken it, there is black water until it has frozen over again. Gunboats can't anchor in a frozen channel, and it snows instead of raining.
- **Fire runs**: Countryside, Winter, Volcano and Archipelago have woods, the same on both sides of the field. Shells, flamers, napalm, the satellite laser, lightning and burning wrecks light them, and the fire goes from tree to tree **where the wind carries it** (the arrow next to the weather; it turns when the weather does). A burning tree hurts whoever stands beside it and hides nobody, and neither does a burnt one: a dug-in enemy in a wood can be burned out, if the wind is yours. Rain puts fires out, and a tank that rolls through flattens a firebreak.
- **Fuel dumps**: One barrel sets off the next, and the trees beside it. Every map has two dumps of four, on pallets; a shell, a flamer or a tank that drives over a barrel is enough. Everything that is red with a white band goes up (on the Moon: white with a red one).
- **Water conducts**: A Tesla bolt that hits a man wading in a river jumps almost twice as far, on to as many as ten, and 40% harder; in the rain it reaches 25% further. Lightning that strikes a river finds everybody within 130 paces who stands in it.
- **Battlefield wear**: Supply crates splinter when caught in explosions or crushed by vehicles; tanks and jeeps flatten the grass and leave the prints of their tracks, blasts and fires blacken the ground. Heavy shells leave craters: men lie in them, tanks and jeeps have to wallow through at 60% of their speed, and rain fills them. Tracks fade away on their own; boards, burst barrels and burnt ground stay.
- **Wrecks are cover**: A destroyed tank doesn't vanish — it burns where it died. The hulk is real terrain: your infantry duck behind it like a boulder, vehicles drive around it, and it smolders for the better part of a minute before sinking away. The battlefield ends up telling the story of the fight — and a knocked-out vehicle in a chokepoint changes the next push through it.
- **Air Command**: All air-delivered strikes — airstrike, paradrop, missile, cruise, gunship, nuke — share one **rearm clock** (~22s, 60s after a nuke). No more back-to-back strike chains; locked buttons show the countdown. And strikes can be **shot down**: Anti-Air guns lead incoming strike aircraft, and a downed plane takes its payload with it — an AA screen is a real answer to an air-happy opponent.

---

## 🙏 Asset Credits

- **Soldier** (all infantry) by [Quaternius](https://quaternius.com/), via [Poly Pizza](https://poly.pizza/) — [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Thank you!

Everything else that moves is built in code.

---

## 🕹️ Inspiration

East vs West is a loving nod to **[North & South](https://en.wikipedia.org/wiki/North_%26_South_(video_game))** (Infogrames, 1989), the Amiga/Commodore-era classic based on the *Les Tuniques Bleues* comics: two armies tugging over one front line, battles you can pick up and play in seconds, and a tone that never takes the war too seriously. This project reimagines that spirit as a modern real-time 3D lane battle — with a procedural military march instead of a chiptune, and a nuke button the original never dared to ship.

---

## 🛠️ Run Locally

**Prerequisites:** Node.js 24 or newer

1. Install dependencies:
   ```bash
   npm install
   ```
2. Run the development server:
   ```bash
   npm run dev
   ```

The Android and iOS apps are the same game in a [Capacitor](https://capacitorjs.com/) shell and need Android 8 or iOS 16. `npm run cap:sync` builds the game and copies it into both native projects. On Windows without Developer Mode it does Android and then stops at a symlink the iOS project needs; run `npx cap sync android` there instead.

[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/PIsberg/east-vs-west-game/badge)](https://scorecard.dev/viewer/?uri=github.com/PIsberg/east-vs-west-game)
