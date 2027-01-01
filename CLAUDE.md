# Last Rampart: guide for Claude

A private, free brick-and-ball game for the owner and friends, drawn as a castle under attack. The owner has no coding knowledge: explain in plain words, do the technical work yourself, and never ask them to edit code or run commands.

The Android app is a thin shell around one web page. When it opens, it reads `live/version.json` from the `main` branch on GitHub, downloads `live/index.html` if the version number is higher, checks its sha256, and uses it at the next start (or when the player taps the update button). A copy that fails to start six times in a row is dropped. If GitHub doesn't answer, it asks the jsDelivr mirror, which can be hours behind. **So pushing `live/` to `main` updates every phone.**

## Files

| Path | What it is |
|---|---|
| `game/src.html` | The page: drawing, input, screens, power-ups, saving, `RULES`. The two typefaces are built in; the originals and licences are in `game/fonts/` |
| `game/engine.js` | The rules: level generation, physics, turns, the robot player. No drawing |
| `game/proven.txt` | Two base-36 digits per level: easing, then the robot's throws. Later levels are proved on the phone |
| `game/release.py` | Builds the page, makes releases, undoes them |
| `live/` | What phones download. Written by `release.py`; don't edit `index.html` by hand |
| `releases/` | The last 5 releases, for undo. Appears with the first `release.py` release; commit it |
| `tests/` | `run.sh` (rules, about 30 seconds), `page.py` (the page in a browser, about 5 minutes), `table.js` (rebuilds `proven.txt`), `replaylog.js` (replays a logged game), `UpdaterTest.java` (the updater) |
| `android/`, `download/` | The app shell and the finished APK |
| `build/` | Scratch output, not in git |

## The owner's fixed rules

Don't change these unless the owner asks.

- Normal levels have 11 columns. Every brick can always be broken. Bricks never move sideways or regain strength.
- Every 5th level is a corridor: 19, 21 or 23 columns of long walls and narrow lanes, all there from the start, no new ranks, no kegs. Every 10th is a harder one.
- Two open rows under the ceiling on every level, and always a way up to them. In normal levels the first and last columns never stay open for long. In corridors the sides are used but not filled: open side lanes are welcome, a solid side is rare.
- A brick keeps the creature and colour it started with until it breaks. In normal levels creatures go by rank within the level, in corridors by share of the strongest number.
- Triangles are an accent, only in normal levels: about 10% of the bricks, never more than 15%, on the corners of larger groups.
- Diagonal laser beams bounce off the side walls. Lasers stand only where their lines hold enough bricks.
- The army drops one row per throw. (In normal levels, when the board is empty, the next ranks come up at once, up to 4 rows.)
- A +1 or +2 that crosses the line is collected automatically.
- Balls fly at 25 squares a second, about 1.6 squares apart. After 10 seconds of a throw they speed up gently, and after 25 seconds faster, so nobody waits for the last few.
- Balls fly straight, with no time limit; only walls and bricks turn them, and they always come home.
- The lowest shot must reach every spot in the bottom row from any launcher position.
- A powder keg destroys all its neighbours when it breaks, whatever their numbers.
- Stars come from points, not from the number of throws. The blocks broken in one round give 10, 20, 30 and so on, and the next round starts at 10 again. A round is a throw plus the power-ups used just before it, so those build the same chain. Clearing the level is one star; `E.goals` sets the other two.
- Earthquake does not set off lasers. Extra balls and the long guide last one throw. The long guide costs 25% of that throw's balls.
- Levels are endless, and the robot must have beaten each one without the tray.
- No ads, no purchases.
- The look is the approved castle under attack: mythical creatures, bright colours on dark navy, balls as small pearl spirits, and the screens described below.

Still changing with the owner's feedback, so read the current values in the code instead of trusting a number written elsewhere: difficulty, number of balls, brick strengths, ball speed and sizes, star limits, power-up amounts, and screen layout.

## Design system

The rules and named values are at the top of the styles in `game/src.html`. In short: controls are cut into the castle wall, and one stone shape shows its state by its height (raised: armed or current; sunk: used up or not reached). One pearl main button per screen; gold only for stars, rewards and the two-brick outline. `shape()` picks the layout (tall, mini, wide) that gives the biggest bricks. Messages stand in the open rows, never on bricks or the aiming line.

## Changing the game

1. Pull first, so that you start from the version phones have.
2. Change `game/src.html` or `game/engine.js`. If a fixed rule or a new one can be tested, add it to `tests/`.
3. If level generation, physics or `proven.txt` changed, follow the next section.
4. Run `tests/run.sh` and `python3 tests/page.py`. The second also builds `build/index.html`. Look at screenshots of what you changed.
5. Publish `build/index.html` to the owner's private test page and tell them what to try. If you don't have its address, ask. Never put the address in this repository.
6. **Wait for the owner's explicit "push it".** "Looks good" about one detail is not that. Never push without it, small fixes and undos included.
7. Release as below.

## When levels change

If level generation, physics or the robot changes, in this order:

1. Raise `RULES` in `game/src.html`. A half-played level then restarts, instead of continuing with the wrong army. Also raise it whenever `proven.txt` changes.
2. Rebuild the table, using the commands at the top of `tests/table.js`. It is slow (many minutes) and can be resumed.
3. Run the tests. `levels.js` fails when the table no longer matches the engine.

Changes to looks, text or screens need neither.

## Releasing

    python3 game/release.py "What changed"

Players read this text, so write it for them. The script runs all the tests and refuses if one fails, if the text is empty, or if the page is incomplete. It only prepares files. Then commit `game/`, `live/`, `releases/` and `tests/` together and push to `main`. Phones may take a few minutes to see it. Afterwards, check that the public `live/version.json` shows the new number.

The page test needs Python Playwright with Chromium. Install it if it is missing; don't skip the test.

## Undoing a release

    python3 game/release.py --undo

This puts the previous game in `live/` under a new, higher number, because phones never go down. It needs the owner's yes and a push, like any release. Running it again goes back one more. It leaves `game/` alone: also restore the older `game/src.html`, `engine.js` and `proven.txt` from git, or the next release brings the unwanted change back.

It checks the older page with today's `tests/page.py`. If that fails only because the test expects something newer, use the version of the test from that release.

## The Android app

Most changes need no new app. A change in `android/` does: a new APK that friends install by hand over the old one.

- Raise `SHELL` in `MainActivity.java` and `versionCode` in `AndroidManifest.xml`. After the APK is built, set `shell` in `live/version.json` to the same number, so that older apps offer the download. Raise `minShell` only if the page can't run in older apps: those then stop getting game updates.
- `android/build.sh` builds and signs `download/last-rampart.apk`, with the page in `live/` built in.
- The signing key is held by the owner. **It must never enter this repository, a log or a chat reply.** Ask the owner for it when you need to build. Without that same key, installed apps can't be updated; friends would have to uninstall and lose their progress unless they copied their progress code.
- If `Updater.java` changes, run `tests/UpdaterTest.java`.

This repository is public, because phones download from it without signing in. Keep personal details, keys and private links out of it.
