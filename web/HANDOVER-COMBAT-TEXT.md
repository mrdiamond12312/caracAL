# Handover: bring caracAL's combat text changes to enhance-comm-ui

For a session working in `E:\userinterface\enhance-comm-ui`. It assumes no knowledge of caracAL.

## The task

On 2026-12-16 the combat text on caracAL's live map was reworked to be organized and readable in crowded fights. The user wants the same result in enhance-comm-ui, in the real game client.

caracAL runs an unchanged copy of enhance-comm-ui's `src/host/combatText.ts` and its `src/lib` helpers, taken at commit `560e66a`. Every change was made around that copy, in an adapter that draws on a 2D canvas. In enhance-comm-ui the changes belong in the module itself, and drawing goes through PIXI. So port the behaviour, not the code.

Line numbers below are for `560e66a`.

### Where the working version is

All under `C:\Users\Hoang Kim Cuong\Documents\caracAL\`:

| File | What to take from it |
|---|---|
| `web/src/pages/live/components/MapCanvas/helpers/textLayout.ts` | The layout. No imports and no canvas, so it can be copied almost as is |
| `standalones/test_text_layout.js` | Its checks, to rewrite as `tests/*.test.ts` |
| `web/src/pages/live/components/MapCanvas/helpers/ecuCombatText.ts` | Everything else: text, icons, outline, grouping |
| `web/src/utils/sprites.ts`, `skillIcon` | Cutting the black background off skill icons |
| `web/src/lib/ecu/lib/settings.ts` | The preference values in use |

## What was wrong

- Each number was thrown along its own random arc, and nothing checked for collisions. Up to 128 text objects were on screen at once.
- Status callouts (`REFLECT!`) launch fast, slow down, and stop at a random height. A new one catches up with the one before it, which the user described as "off a beat".
- Outlines were tinted like the fill, or white with a glow, so text blurred into its own edge.
- Minor hits shrank until they were unreadable, while callouts were huge.
- Burn labels of stacked mobs printed on top of each other.

## What to build

### 1. Layout (the main change)

Replaces the fountain, crit fan and vertical motion in `applyMotion` (451).

- Give each floater a free spot near `followX`/`followY` when it appears, then let **all of them rise at one speed** (0.012 map px per ms). With one speed, they cannot run into each other.
- Seat important ones first, and let them look further for a spot: own numbers, pack totals, heals and callouts.
- Callouts prefer to stack straight up over their owner instead of moving sideways.
- New text avoids names, HP bars and burn labels. Text already up does not move for them.
- If a total grows wider and touches an older text, it slides over to a new spot.
- A floater that finds no spot within 400 ms is left out, because a late number misleads.
- Measure the box at the settled size, without the spawn pop.
- Keep the pop, the fade and the count-up.

### 2. Size and outline

In `computeBaseScale` (817), `createFloaterText` (1021) and `combatTextStylePatch` in `floatTextStyle.ts`.

- Limit the scale to 0.9–1.5, and to 1.1 at most for callouts.
- Drop the ×1.5 growth on merge (`MERGE_GROW`, 402). It made minor hits larger than real ones.
- Use one dark outline for everything: `#16110d`, 3 px, round joins. No shadow or glow.
- Mix dark fills (MP, reflect, grey) toward white until their luma reaches 130.
- **The selected character's own numbers** get a white rim outside the dark outline (a 6 px white stroke under the 3 px dark one). This replaces the current white stroke and glow. The user asked for a clear way to tell their own numbers apart.

Preferences used: `alpha: 1`, `mergeWindowMs: 500`, `critBackdropAlpha: 0` (the faint `2X` read as a second number).

### 3. Wording

| Before | After |
|---|---|
| `-2911 (+457)` | `-2,911` |
| `🪓7👾 -10,275` | `[Cleave icon] ×7 -10,275` |
| `💥8👾 -47,687` | `💥 ×8 -47,687` |
| `STAB!` floating apart from `-3333` | `-3,333 STAB!` |
| `REFLECT!` three times | `REFLECT! ×3` |
| `M` (Magiport) | `Magiport!` |

- The order in pack totals is **skill, mobs, damage**. The user asked for that order after seeing it the other way round.
- Skill words come from `G.projectiles[...].hit_text`: STAB!, PUNCH!, PURIFIED!, SLAM!, SMASH!, POISONED!, SUPERSHOT!. If the hit shows no number, keep the word as its own callout.
- Fold a repeated callout only for the same text on the same entity within 1500 ms of the first one appearing. Each repeat replays the pop.

### 4. Cleave: crits get their own total

Cleave-like hits (`aoe`, or source `cleave`) roll crit per mob. Show two totals: `×5 -8,200` and `×2 crit -9,400`.

Today `spawnOnEntity` (1653) pulls each cleave crit out of the total and shows it alone. Give cleave crits their own pack group instead. `aoePackKey` in `combatTextSynth.ts` decides the group, and `joinBlast` (631) fills it. caracAL gets the same effect by disguising those hits as splash with a fixed `pid`; do not copy that trick, it only exists because the module could not be edited there.

### 5. Game icons instead of emoji

| Text | Icon |
|---|---|
| Pack total, heal | `G.skills[hit.source].skin` |
| Splash or explosion | keep 💥, the user likes it |
| Ranger heal (source `attack`) | keep 🏹 |
| Potion | the `G.items` entry of type `pot` whose `gives` matches the stat and amount (`+500` MP is `mpot1`) |
| `+100` MP, `+50` HP | `G.skills.regen_mp`, `G.skills.regen_hp` |
| Debuff, both callout and row under the feet | `G.conditions[key].skin`. Cursed and Marked already point to their skill's icon |
| Tangled, Deep Meditation (`fingered`) | the `entangle` and `4fingers` skill icons |
| Lifesteal | `G.conditions.mlifesteal.skin` (the lifesteal scroll) |
| Gold | the coin stack in `G.animations.gold.file`. The `gold` icon is a gold bar |

- Server texts for potions and regen carry `args.s` set to `hp` or `mp`.
- Hop Sickness, Stunned and Weakness all share `condition_bad`. The user asked for it anyway.
- `src/lib/gameIcon.ts` already has `conditionSkin`, `skillSkin` and `itemSkin`. Check them before writing new lookups.
- **Trim the black background of skill icons.** Clear only the black connected to the border, so dark details inside the art stay. Skip this for item icons: they are cut out already, and it would eat their dark edges.

### 6. Burn and debuff labels

- **Keep the `tick / intensity` line** under the burn total. It was removed at first and the user wanted it back.
- Where mobs stand on top of each other, show only the biggest burn total.

## Differences to expect in the real client

None of this has been tried in the game. Check these first:

- **The white rim needs two strokes.** A `PIXI.Text` has one, so it probably takes a second text behind the first.
- **Icons must be PIXI sprites.** The helpers in `gameIcon.ts` mostly return HTML. The client's own `new_sprite(name, "item")` makes item sprites; whether it works for skill icons is unchecked.
- **Changing a text or its style redraws its texture.** Do it when something changes, not every frame.
- **Number and skill word arrive separately.** The client calls `d_text` with the skill word just before the number, the way it does with `2X`. `stashPendingCrit` (1274) is the pattern to follow.
- **First mob shown twice.** In caracAL, a pack's first mob showed both alone and in the total until all hits of a batch were registered before drawing. The client's `draw_trigger` may already prevent this.

Two choices are specific to caracAL, so ask the user before copying them: the Inpin Hongmengti font, and hiding XP gains (its HUD has an XP bar).

## Known leftover

A lone grey `2X` sometimes appears, seen next to `OOPS`. The cause was not looked into. It may be the unpaired crit label being shown after its wait in `stashPendingCrit`.

## When it is done

- `npm run typecheck` and `npm test`. Existing tests cover the current motion, style and merge behaviour, so some will need new expectations.
- Look at a crowded fight in the real client, with several cleaves and reflects at once.
- caracAL can then copy the new module and drop most of its adapter. `web/HANDOVER.md` there explains how to update the copy.
