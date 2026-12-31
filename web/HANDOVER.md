# Live map: handover

The live map replaced bwi. It is a React page, served by caracAL on `web_app.port` (default 924). It shows the focused character's map with tiles, sprites, projectiles and combat text, plus HUD cards, a nearby list, a log feed, side panels and graphs.

State on 2026-12-15: everything below is built and checked in Chrome against live data, except where **Unverified** says otherwise. Nothing is committed (branch `feat/alpathfinder`).

Themes (`slant`, `zzz`) and colour profiles: see `HANDOVER-THEME.md`.

## Run it

```
pnpm install          # root; web/ is a pnpm workspace package
pnpm build-web        # builds web/dist, which caracAL serves
npm run start         # caracAL; open http://localhost:924/
pnpm dev-web          # optional: Vite dev server, proxies /live /storage /history /log /data.js to :924
```

Config: `web_app.enable_live_map: true`. Old configs with `enable_bwi` or `enable_minimap` still turn it on (fallback in CharacterCoordinator).

Changes in `monitoring_util.js` or the coordinator need a caracAL restart. Page changes only need `pnpm build-web` and a browser reload.

## Data flow

1. **Character process** (`monitoring_util.js`, `register_stat_beat`): every 50 ms it sends a `stat_beat` over IPC. That carries the stats, position, map, `skin`/`cx`, `items`, `slots`, `pdps` and `s` (conditions), plus nearby `entities`. It also carries the socket events seen since the last beat: `hits`, `actions` and `texts` (`disappearing_text`).
2. **Coordinator** (`standalones/CharacterCoordinator.js`, inside `if (live_map)`):
   - `/live`: an SSE stream every 50 ms of `{beats, logs, hits, actions, texts}`. Events get a global `seq` plus `at` and `by` (the character that saw it), and are kept for 1.5 s. The page takes each `seq` once, and only from the focused character.
   - `/storage`: localStorage and sessionStorage entries, except the `caracAL` marker.
   - `/history?range=ms`: from `src/LiveHistory.js`, a 30 s sample per character (gold, level, xp, pdps, dps), appended to `localStorage/live_history.jsonl` and kept for 7 days. DPS counts only hits where `hid === by`, so each hit is counted once.
   - `/log`: the tail (256 KB) of the `.jsonl` file in `log_sinks`.
   - `/data.js`: `G` for the latest game version. Each character's pino stdout lines are also tapped into `logs`.
3. **Page** (`web/`): Vite + React 18 + TypeScript + Tailwind 3 + Recharts. The structure follows the e-neighbor repo: `components/<Name>/index.tsx`, `hooks/`, `helpers/`, `const/`, the `@/` alias, `T`-prefixed types, and prettier with single quotes and width 100.

## Where things are (`web/src`)

| What | Where |
|---|---|
| Page layout and Map/Gear toggle | `pages/live/index.tsx` |
| Map tiles (painted once per map, cached) | `MapCanvas/helpers/drawMap.ts` |
| Sprites, cosmetics, item icons (copied from the client's XYWH / cosmetics_logic) | `utils/sprites.ts` |
| Entities, nameplates in class colours, anchors | `MapCanvas/helpers/drawEntities.ts` |
| Projectiles from socket `action` | `MapCanvas/helpers/projectiles.ts` |
| Combat text | `MapCanvas/helpers/ecuCombatText.ts` (stand-in AL client) + `lib/ecu/` |
| HUD cards (ZZZ/Deadlock style). Their bar and ring animations cost the most frame rate, but moving them only when React renders (4 times a second) looked laggy to the user; `will-change` keeps each card's redraw to itself, and Low perf in the settings menu (`hooks/useSavedFlag.ts`, as are Small caps and Free cam) turns that motion off | `CharacterHud`, `PartyGroup`, `themes/slant/StaggerBar`, `themes/zzz/UnitPlate` |
| Nearby players and monsters | `NearbyList` |
| Boss bars over their heads and our own name tags: one HTML layer that `MapCanvas` moves every frame and stacks by map y, combat text starts above the bars; `isBoss` in `const/live.ts` | `BossBars` |
| Buffs and debuffs, Cow Retro's look (`.fx-icon` in `global.css`) | `components/EffectsRow` |
| Class and boss art (`public/emblems/`: `<class>.webp` whole, `<class>-small.webp` behind names; both fade out by their own alpha) | `components/Emblem`, `UnitCard`, `InfoPanel` |
| Hover cards: units, effects, items (innermost `useHover` wins) | `UnitCard`, `components/HoverCard`, `hooks/useHover.ts`, `utils/unitInfo.ts` |
| Character tab (doll posed by cow-retro's `weaponPose.ts`, client 4×4 equipment, inventory), Bank, Storage | `InfoPanel`, `ItemGrid`, `StorageTab` |
| Log feed and modal (LogPrinter format) | `LogFeed`, `LogModal`, `components/LogLine` |
| Graphs | `StatsPanel`, `hooks/useHistory.ts`, `hooks/useRollingDps.ts` |
| Tracer: gold (`tradeLog`, `exchangeLog`, `upgradeLog`, `deathLog`) and efficiency (`killLog`, loot's `baseGold`, damage taken and healing from `/history`), from the bots' ledger (checks: `node standalones/test_gold_ledger.js`, `test_efficiency.js`) | `TracerModal`, opened from the bar above the graphs |
| Themes (CSS variables) and the type scale | `themes/`, `global.css`, `const/theme.ts`, `tailwind.config.js` |

## Combat text: how it works

To bring the 2026-12-16 changes to enhance-comm-ui itself, see `HANDOVER-COMBAT-TEXT.md`.

`lib/ecu/` holds **unchanged copies** of enhance-comm-ui@560e66a (`E:\userinterface\enhance-comm-ui`): `host/combatText.ts` and its `lib/*`. Three small stand-ins replace its heavy dependencies:
- `host/al.ts`
- `lib/settings.ts`
- `lib/gameIcon.ts`

`ecuCombatText.ts` fakes just enough of the AL client for the module to run: `window.PIXI` (Text/Container), `entities`, `map`, `socket`, `colors`, `d_text` and `step_d_texts`. It replays each hit the way the client's `socket.on("hit")` handler does, and draws the text objects the module creates on the canvas.

Icons come from the game: the skill behind a pack total or heal, the potion by amount, the debuff's own, the lifesteal scroll, and coins for gold (`skinsOf` in `ecuCombatText.ts`). The module's emoji are the fallback.

The adapter decides where texts go and how they look, so crowded fights stay readable: `textLayout.ts` seats each text on a free spot, off names and hp bars, and all rise at one speed (`node standalones/test_text_layout.js` checks it). Outline, size limits, repeat counts (`REFLECT! ×3`) and the white rim on the selected character's own numbers are in `ecuCombatText.ts`; the prefs are in `lib/settings.ts`.

To update from enhance-comm-ui:
1. Copy the files again and keep the one-line header (plus the `// @ts-nocheck` on `combatText.ts`, needed because this project's TypeScript is stricter).
2. Add a stand-in only if a new import pulls in something heavy.

## Buffs and debuffs

`lib/ecu/ui/` and `lib/ecu/lib/{format,serverClock}.ts` are unchanged copies of enhance-comm-ui@cf8c960: which conditions show, their tooltip lines, the ring and the exit delay. Stand-ins: `host/globals.ts`, `host/react.ts`, `lib/controlState.ts`, `themes/index.ts`. ECU's `EffectIcon` itself needs the game client's DOM, so `components/EffectsRow` draws it anew. `penalty_cd` is left out: it comes and goes with every hit.

The cards' attack, armor, gold, luck and so on come from the beat (`STAT_FIELDS`, `MONSTER_STATS` in `monitoring_util.js`) and need a caracAL restart; a field the feed lacks is left out of the card. Check: `node standalones/test_stat_beat.js`.

## User preferences learned (follow these)

- Edit only on an explicit request; propose first when the user only reports something. Keep promised scope honest.
- Type scale: 16 px base, title ×1.5 (24 px), subtitle ×1.25, caption 14 px. Small caps instead of all-caps.
- Fonts: Inpin Hongmengti (`web/public/fonts/`, gitignored, copied from the user's fonts) everywhere (`font-sans` is Inpin since 2026-12-15). No mono font. Panel text never larger than the tab labels (16 px).
- HUD: Deadlock-style tilt and wedge bars that narrow toward the portrait. The selected character gets longer bars and a moving shimmer, not a bigger card. Name row with an outline, not a shadow. No box around cards.
- Colours: class colours come from enhance-comm-ui `colors.ts`. HP fill blends orange to yellow with a glow. No top-edge sheen on bars.

## Unverified / open

- 2026-12-15 pass 2 (needs a caracAL restart to fully check): `/live` now sends only new events and changed logs per connection, and the page throttles React to 4 Hz while the map reads `feedRef` every frame. Skill effects come from socket `ui` and `disappear` (`fx` in the beat) and are handled in `MapCanvas/helpers/skillFx.ts` + `fx.ts`. Cosmetics and weapons are a port of `cosmetics_logic` (`utils/sprites.ts`), and projectiles follow `map_animation`. NPCs are drawn from `G.maps`, monsters use `G.monsters[].size`, and `penalty_cd` is filtered in the `gameIcon.ts` stand-in.
- Entity effects follow the client (2026-12-16): shakes, clones, cleave's rope, filters, stands, gravestones, fades, live NPCs and the walk cycle's pace. A caracAL restart is needed for the feed fields they use (`npc`, `speed`, `stand`, `pzazz`, `shield`, and the `light`, `upgrade`, `tavern` and `emote` events).
- Cosmetic emotes are in `MapCanvas/helpers/emotes.ts`, without their sounds.
- Not ported: Tavern games, and seasonal event effects (reindeer, graveyard, trick or treat, witch cipher, cave entry).

- **Unverified until caracAL is restarted:** projectiles, `texts`, and burn intensity and debuff rows from `s`.
- Cosmetics: `upper` armor is done. Wings, tails, `face`/`makeup`/`beard` layers, `no_hair`/`no_hat` props and weapons are not drawn.
- Combat text: enemy aggro callouts (GRR from `game_response`) are not forwarded, and there is no in-page settings UI for the module's prefs (defaults are used).
- Map groups (trees, roofs) are painted under characters, and water animation stays on frame 0.
- The `/live` stream resends all log lines and recent events on every push (about 20 times a second). Fine locally, wasteful over a network.
- The web port listens on all interfaces, as bwi did, and `/storage` and `/log` are open to anyone who can reach it.
- `presentation/bwi.png` was deleted and the bwi sections of the README were rewritten.
- The `LiveHistory` self-check lives in the session scratchpad, not the repo. Moving it to `standalones/` would keep it.
