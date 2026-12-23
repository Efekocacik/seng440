# The Borrowed Ring (CO10 G19)

A branching journey game for SENG 440 (TMMi v2.0 learning material). You wake beside a pond with no memory, a ring that does not fit, and people who take you for the king's Measurer. Along the road you build your own tests (a rope bridge, a remedy dose, a gate) and your choices change later scenes and the ending.

Team: Kerim Efe Kocacik, Emre Tek (co-group CO10, team G19).

[Play online](https://tkemre.github.io/borrowed-ring-440/) · [Watch the narrated demo (MP4)](demo/CO10_G19_DemoVideo.mp4?raw=true)

## Play

Open `index.html` in a browser. It is a single file, works offline and needs no server. Progress is saved in the browser's local storage.

## Build

Requires Node.js. No packages to install.

```sh
node build.js
```

This reads the sources below, checks the story for broken links and for trials that cannot be caught, and writes `index.html`. The output reports mapped goals and any outstanding evaluation data.

```sh
node build.js --final
```

The strict check for the submission build. It stops with an error while team content or pilot data is missing.

## Layout

| Path | What it is |
|---|---|
| `content/story.js` | Scenes, choices, flags and the three trials |
| `content/goals.json`, `content/model.json` | TMMi goals and the learning model |
| `content/team.json` | Decisions, references, review text, marking key and aggregate evaluation fields |
| `src/art.js`, `src/world.js`, `src/styles.css`, `src/template.html` | Artwork, world renderer and interface |
| `src/game.js`, `src/testlab.js`, `src/study.js` | Game flow, the test bench and the study tools |
| `build.js` | Builds `index.html` |
| `demo/` | Demo video, its captions and the script that records it (`node demo/record.js .`, needs Chrome, ffmpeg and macOS) |
| `docs/` | User guide, learning design sheet and design file (include facilitator answers) |

## Learning and evaluation

Each location pairs a planning decision with an evidence-based review. K1 covers strategy and testing habits, K2 planning and control, and K3 design, execution and environment. The game provides immediate feedback. Discovery counts and learning scores are separate.

For an independent pilot, send players only the game link. Answer all eight questions before play, finish the journey and answer them again. Download the JSON record and share it privately with the facilitators if you consent. Keep individual responses out of this repository. Facilitators use the guide to score each set out of eight.

Three students reported participation. Two paired response sets were used for descriptive scoring. See the design file (page 7) for evidence limitations, observations and revisions.

## Technical verification

With Python, Playwright and Chrome available, run `python3 tools/test_player.py`. Set `GAME_URL` to test a deployed copy. The test uses synthetic answers in an isolated browser session. It checks all locations, rejection and retry, and the record export. Never count its output as participant data.
