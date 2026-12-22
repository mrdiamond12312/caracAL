# Themes on the live map

Read `HANDOVER.md` first. Built on 2026-12-23, uncommitted on `feat/alpathfinder`.

## How it is split

| Choice | Options | Changes | Where |
|---|---|---|---|
| Theme | `slant` (default, the look before the split), `zzz` (Cow Retro's vital bar) | shapes of cards and bars | `src/themes/<name>/` |
| Colours | `default`, `night` | colour variables only | `src/global.css` |

- `src/themes/types.ts` lists what a theme supplies (`TThemeParts`); the page components call `useThemeParts()` and never ask which theme is on. A new theme is a folder, a line in `themes/index.ts` and a name in `const/theme.ts`.
- A theme's CSS, bar colours and Low perf rules are in its own `styles.css`.
- Colour profiles win over a theme's colours by selector length, not by load order.
- Storage keys are new. The old `caracal-live-theme` may hold `zzz`, which meant today's `slant`.
- `--hud-hp` is monsters' HP and danger, `--hud-hp-fill` players' HP. `night` had both red; players are mint now.

## What the user decided for `zzz`

- Named `zzz` because Cow Retro is the one based on Zenless Zone Zero.
- Our own party is one joined plate in a row, as ECU's squad strip: equal plate height, no gap, no yellow frame, level, server and ping under it, bars longer than the nearby units' (the selected one has its server and ping by the name, level and xp under it). Stacked on phones (portrait), and in the Gear view.
- The selected character trades places with its party's first (CSS `order`: moving DOM nodes would replay animations), with two solid impact frames. Stripes in them looked like slant's bar ticks.
- Its foot ends where MP starts.
- Buffs are ECU's "Shared" mode: one strip per party, each effect once, from whoever has it longest. Characters without a party keep their own.
- Nearby plates touch side by side.
- Impact frames also play when one character logs in (as on selecting) or drops out (white silhouette on black, then the plate falls), but not when the whole feed goes or returns (`useComings`).
- A character still logging in is an empty striped plate; while the feed is lost our own cards turn into that plate with a spinner. `slant` keeps its plain text and shows nothing on a lost feed, as the user wants.
- Buttons, menus and panels follow Cow Retro too: pills in a capsule, round panels with a black edge. The components only name each part (`ui-panel`, `ui-tabs`, `ui-button`, …) and `zzz/styles.css` shapes them; `slant` has no rules for these names. A new button needs `ui-button`, and `aria-pressed` if it can be the chosen one.
- From the game's own menus (https://zenless.hoyoverse.com/en-us/news/113767, 2026-12-23): italic tabs slanted towards their neighbours, the red close button, gold in a black pill (no zeros in front: the user turned them down), a cross in empty slots, a panel's name huge behind it (`data-mark`). The chosen tab pops out and drifts from yellow to orange.
- Hover, the user's call: buttons fill with orange and nothing else (no ring), tabs have no hover look, the close button pops and drifts like the chosen tab.
- The bottom bar (both themes) holds only Free cam, Settings and the information; every other setting is a side-by-side choice in `SettingsMenu`.
- In both themes nearby monsters are grouped by which of our characters they attack, its name in the heading. The user tried it beside the name (cut off), on the HP bar (hides it) and as a face (wants the name).
- In both themes nearby units and headings slide in and out (those that went are kept for a moment); in `zzz` the plates have the impact frames instead, but not when the character or map changes, which would flash the whole list, and an item slot pops when its item or level changes. Off in Low perf and with reduced motion.
- Items and hover cards keep the client's look.

In both themes: only the portrait, name and bars take the mouse, and party titles lie over the rows below.

## Good to know

- `index.html` has no viewport tag, so phones lay the page out 980px wide and `md:` rules do not apply to them. Use orientation, or add the tag and check both themes.
- Bars: the fill snaps, a sliver of the loss or gain shrinks in 12 steps (`lib/ecu/themes/cow-retro/`, unchanged copies). No live filters.
- Not brought over: stun, sleep and the like on the face (`PlateFace`), heal and damage previews.
