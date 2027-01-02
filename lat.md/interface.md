# Interface

What the player sees besides the battlefield, and how the mouse, the keys and the camera get at it.
HUD state comes from a snapshot ten times a second.

## App and the HUD

`App.tsx` owns the screens, `GameCanvas` the battle; what both show comes from the snapshot, never
from the refs.

`App.tsx`: HUD layout, keyboard shortcuts, spawn request validation, map/side/mode selection, CPU
level, lane selector, pause/speed.

`components/BattleHud.tsx` is the DOM HUD over the battlefield: `ScoreBoard` (both sides' standing
and cash, clock, match-point notch; hidden in flag battles, whose flag clock is the scoreboard) and
`CalloutBanner` (`GameState.callout`). Fed by the 10fps snapshot.

`components/MenuParts.tsx` is what the menu is built from: `MenuPanel`, `MenuLabel`, `Choice` (one
of several), `Switch` (on or off). A new setting is one of these in the left panel, a new mode a box
in the right column; both columns stretch to the same height.

`components/MapThumb.tsx` has the menu's painted map thumbnails (inline SVG, one scene per
`MapType`; a new map needs one).

`components/Fireworks.tsx` is 2D-canvas rockets over the end screen (the 3D scene has stopped
ticking by then); silent under `prefers-reduced-motion`.

Menu prefs persist in localStorage (`ewv-prefs`).

## The buy panel

`components/UnitCards.tsx` has one card per unit and side, and a tip that says whom it beats and
whom it fears.

`UnitCatalogue` (a side's cards) and the intel tip beside them. `INTEL` holds what each unit is for,
whom it beats and whom it fears. The tip is a portal on `body`, because the panel scrolls and so
clips whatever is inside it; cards listen for `pointerover`, since React drops the `pointerenter`
when the element under the mouse was just removed (the menu, on Deploy). Cards are found by
`[data-unit][data-team]`.

`components/UnitPicture.tsx` has `UnitPicture` and `UNIT_SHEET`, the cell order of
`public/units.webp`. **Changed a model, its paint or that list? Run
`node scripts/unit-portraits.cjs`** (dev server, ~2 min): it photographs every unit out of the
running game.

## Compact layout

A phone on its side gets a slim header and scrolling panels, and the field fills whatever is left.

`App.tsx` derives `compact` from `window.innerHeight < 520` (mobile landscape): slim header (no
title, tight gaps), scrollable side unit panels, single-line command-bar buttons, a compact splash
menu, and the field manual hidden behind a header **Manual** toggle (`showManual`, defaults on for
desktop). Portrait mobile (`innerWidth < 700 && portrait`) shows a full-screen rotate prompt.

Canvas sizing is measured, not estimated: `App.tsx` holds refs on the header, both side panels and
the command bar, computes the exact space between them (a `ResizeObserver` + resize/orientation
listeners re-run it) and passes `viewW`/`viewH` to `GameCanvas`, which uses them verbatim (its
internal window-based compute is only a fallback when those props are absent). The battlefield
therefore fills the gap between the toolbars on any screen — height-limited on phones, width-limited
on desktop. With the manual open on desktop the page simply scrolls; the play area keeps the
viewport.

## Selecting and clicking

Left-drag selects, a click picks the man one meant, and the camera orbits on the right button.

Left-drag on the battlefield is the **selection marquee** (`BoxSelect` in `GameScene.tsx` — it lives
inside the Canvas because picking projects each unit's field position through the live camera). The
camera therefore orbits on **right-drag** (`OrbitControls` `mouseButtons`); touch is unchanged, one
finger still orbits. Releasing a marquee also lands as a click on open ground, which would clear the
selection you just made — `GameCanvas` swallows exactly one click after a drag (a *flag*, not a time
window: R3F dispatches the click on the next frame, and a slow frame is hundreds of ms wide).

Clicking a unit still selects it plus its squad; a second click within 400ms selects all units of
that type.

**A click on open ground first asks who was meant**: `handleCanvasClickGuarded` takes the nearest
unit within 16 px of the pointer (28 for a finger, or the unit's own size) through the camera API's
`unitNear`, because a soldier covers about ten pixels in the opening view and R3F only hits what the
ray hits. With a strike armed the click stays where it is. The marquee and `unitNear` share
`unitInWindow`, which knows hills and altitude: never project a unit at a bare `y`. smoke44.

`components/ClickableGroup.tsx` is the R3F click-target helper.

## Minimap

A small Canvas-2D picture of the field that one can click to look somewhere else.

In the code: `MiniMap` in GameCanvas.tsx.

Canvas-2D, redraws from engine refs every 150ms — terrain, smoke, capture rings, team unit dots (air
= cross), the camera's viewport bracket (via the camera API's `state()`), and click-to-pan
(`panTo(x)`).

## The camera

`HomeFrame` and OrbitControls own the view of the field, until a driver, the finale or a nuke takes
it for a while.

`HomeFrame` places the opening camera as close as the window's shape allows with the whole field in
view; `reset()` returns there.

While a player drives a unit by hand ([[units#Driving a unit by hand]]), `ChaseCam` in
`components/GameScene.tsx` owns it instead, and gives back the exact framing it took over from.
`FinaleCam` takes it last, when a battle is decided: it shows the losing side's headquarters going
up before the end screen.

The nuke also fires a **cinematic camera punch-in** (panTo + zoom to ground zero, restores the exact
previous framing from a `state()` snapshot after ~2.6s).

The camera API (`onCameraApi` from GameScene): `zoom/pan/reset/state/panTo`, also exposed as
`window.__ewCam` (`zoom(factor)` scales camera *distance* — <1 moves in).

## Colorblind assist

East's identity color becomes amber at the UI seams (`cb` prop, `ewv-cb`).

Module-level `CB_MODE` is set synchronously in the GameScene body and the Canvas remounts via its
`key` so tinted GLB clones re-evaluate; neutral capture rings shift white under the mode.
**`GameCanvas` must pass `cb` down to `GameScene`** — it long passed the flag to the minimap only,
so `CB_MODE` never went true and the entire 3D scene (unit tints, team rings, flags, capture
markers) kept rendering East in red however the toggle read. That went unnoticed while the tint
strength was so low that hulls looked identical anyway; once the tint actually bit, the toggle had
to work.

## Commanders on the radio

The computer's commanders have faces, voices and something to say. The engine only reports cues.

**The radio** is how you meet them: the engine appends to `cuesRef` (`cue(key, team)`, next to the
callouts) and the snapshot carries `GameState.foe` (only when one human fights one computer) and
`GameState.cues`; everything else happens in `commanders.ts` and the HUD. Presentation only, so
neither is in the checksum. Off switch `ewv-radio`, smoke39.

`commanders.ts` is pure: names, every radio line, and `listen()`, which decides which cue gets a
remark (weight, silence owed, no repeats). A new remark is a new string; a new occasion is a
`CueKey` plus a `cue(...)` call in GameCanvas.

`components/Commander.tsx` has their portraits (`Portrait`, SVG, three moods), the battle radio
(`CommanderRadio`) and the end screen's `Verdict`.

`services/voice.ts` is what they sound like. `speech(text, voice, mood)` turns a line into syllables
(pure, the same line always gives the same ones), `utter` plays them: a buzz at the speaker's pitch
through two filters where the vowels sit, then a narrow, overdriven radio band. A voice is six
numbers in `COMMANDERS`; `speechMs` is how long the mouth moves. smoke39 hangs an analyser on the
loudspeaker and measures the pitch.

## Sound and music

Everything one hears is made in `services/audio.ts`, no files.

Web Audio API procedural sound effects + looping battle-march music (singleton `soundService`);
master mute and music toggles persisted to localStorage (`ewv-muted`/`ewv-music`). The march is
**adaptive**: `setMusicIntensity(level, tension)` (driven from the 10fps UI tick; the service owns
3s de-escalation hysteresis) adds bass/snare/brass layers and a +10% tempo at bar boundaries — the
scheduler only queues ~1 bar ahead, so no gain-gating is needed. SFX are **spatial**: two buses
(high = cracks/clicks behind a shared zoom lowpass, low = engines/blasts) fed by pooled
StereoPanners; positional methods take a world `x`, `setListener(focusX, dist01)` pans/attenuates
against the camera (nuke deliberately skips both). `shellShock(strength)` rings + ducks everything
via a dedicated gain stage that can't fight the listener.

## Shell shock

A heavy blast near the camera blurs the picture and deafens the ears for a moment.

In the code: `shockRef`, decays in GameScene's `ShockDriver`.

Heavy blasts near the camera focus (same span math as the minimap bracket) drive chromatic
smear/desaturation/vignette + a deafened-ears ring with an audio duck. The post effects are
constructed from `postprocessing` directly and mounted as `<primitive>`s — the
`@react-three/postprocessing` prop wrappers `JSON.stringify` their props for memoization, which
**crashes on anything carrying r3f's circular `__r3f` state** (this white-screened the app when refs
were passed to them; don't reintroduce wrapper-prop-driven effects).

## Adverts

`services/crazyAds.ts` talks to the CrazyGames SDK, and only where that site runs the game.

On in production builds and off on the dev server, unless `?target=crazygames` (or any other
`?target=`) says otherwise. The SDK throws on every call on a foreign domain, so each call also asks
for a live environment. On localhost it covers the end screen with a stand-in ad: a test that looks
there blocks it.
