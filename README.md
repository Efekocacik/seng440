# The Borrowed Ring (CO10 G19)

A branching journey game for SENG 440 (TMMi v2.0 learning material). You wake beside a pond with no memory, a ring that does not fit, and people who take you for the king's Measurer. Along the road you build your own tests (a rope bridge, a remedy dose, a gate) and your choices change later scenes and the ending.

Team: Kerim Efe Kocacik, Emre Tek (co-group CO10, team G19).

## Play

Open `index.html` in a browser. It is a single file, works offline and needs no server. Progress is saved in the browser's local storage.

## Build

Requires Node.js. No packages to install.

```sh
node build.js
```

This reads the sources below, checks the story for broken links and for trials that cannot be caught, and writes `index.html`. The output lists the academic fields the team still has to fill in (`Pending team input`).

```sh
node build.js --final
```

The strict check for the submission build. It stops with an error while team content or pilot data is missing.

## Layout

| Path | What it is |
|---|---|
| `content/story.js` | Scenes, choices, flags and the three trials |
| `content/goals.json`, `content/model.json` | TMMi goals and the learning model |
| `content/team.json` | Team-written review text per trial |
| `src/art.js`, `src/world.js`, `src/styles.css`, `src/template.html` | Artwork, world renderer and interface |
| `src/game.js`, `src/testlab.js`, `src/study.js` | Game flow, the test bench and the study tools |
| `build.js` | Builds `index.html` |
| `docs/` | Draft user guide and design file |

## Status

This is a work in progress. The game engine and interface are in place. The TMMi mapping, questions with answer key, misconceptions, evidence, case text, contributions and pilot results are written by the team and are still being added.

## AI use

AI assistance is declared in the submission's declarations file. The academic content (TMMi mapping, questions, answer key, misconceptions, evidence, case) is the team's own work.
