# Zombie Defense

A single-player strategy game set in the near future. Build up your homestead by day and defend your family from zombies by night, with automated turrets and drones you command. The nights never stop: see how many you can survive.

It grew out of [Knight's Keep](https://github.com/bigonese101/KnightsKeep) and reuses its map controls, pathfinding and day and night cycle.

## Play

Open `index.html` in a browser on Mac or Windows. There is nothing to install and it works offline.

## Where it stands

The first playable version has a new map each game with mountains and rivers, zombies from any open side, one turret, one ground drone, wood, metal, and electricity that generators make and power lines carry.

Step 2 is under way: crop fields and greenhouses feed the family, extra food sells for gold, and gold buys tech such as laser turrets. From night 8, waders cross the rivers.

Next: 3. flying drones and more towers and zombies, 4. balance and release.

## Change the game

| File | What it holds |
| --- | --- |
| `src/sim.js` | All the rules: map, electricity, zombies, turrets, drones, balance tables |
| `src/art.js` | Every building and character, drawn in code |
| `src/game.js` | Screen, controls, sound and panels |
| `src/index.template.html` | Page layout and styles |

After a change, rebuild `index.html` (needs Python 3):

    python3 build.py

## Tests

These need Node.js.

    node tests/rules.js   # rule checks: maps, power, barriers, drones, endless nights, saving
    node tests/bot.js     # simulated players, for tuning difficulty

## Fonts

Saira and Saira Condensed are bundled under the SIL Open Font License 1.1. Their licences are in `fonts/`.
