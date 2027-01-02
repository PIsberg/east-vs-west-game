This directory holds what one has to know about each system of East vs West 3D and cannot see by
reading its code. It is managed by [lat.md](https://www.npmjs.com/package/lat.md): `// @lat:`
comments in the source point to the section a file belongs to, `[[wiki-links]]` join the sections,
and CI runs the check that both still resolve. How to read and change it: `CLAUDE.md`.

- [[dual-state]]: refs for the simulation, React state for the HUD
- [[game-loop]]: the tick, the shop, how a match ends, match point, counter-offensives, weather, income, ranks, callouts
- [[combat]]: the projectile resolver, whom a gun picks, grenades, air strikes and anti-air, firing signatures, smoke, fog of war
- [[units]]: how to add a unit; engineer, riding, bunkers, gunboat, Mammoth, rockets, obstacles, abilities, upgrades, orders, driving
- [[movement]]: locomotion classes, obstacle avoidance, cover, the stuck watchdog, the spatial hash
- [[cpu-ai]]: what the computer buys, difficulty, personality, assaults
- [[battle-systems]]: gold train, forces of nature, fire, landmarks, depots, Capture the Flag, bosses, War Cards, wrecks, wear
- [[modes]]: Special Operations, Endless, Long March, Daily, Boot Camp, challenges, Grand Campaign, service record
- [[online-play]]: determinism, transport, lockstep, lobby, desync
- [[map-system]]: coordinates, terrain generation, houses one can hold, ice, lava, chasm
- [[interface]]: HUD, buy panel, phones, clicks, minimap, camera, radio, sound
- [[rendering]]: instancing, fire, tone curve, drawing on demand, baking, memoization, shadows, lights
- [[unit-models]]: team paint, the soldier, his clips, machines, aircraft, paratroopers
- [[scenery]]: relief, hills, country, trees, grass, river, bridges, houses, rocks, craters, flags, railway, headquarters, landmarks, weather
