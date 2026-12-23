# Techni Stack

A fast-paced neon arcade tower-stacking game styled with the Sweetie 16 color palette.

## Overview

In Techni Stack, sliding neon slabs sweep back and forth above your tower. Drop each slab at the right instant to stack it on top of the block beneath it—any overhanging edge is trimmed away, shrinking your target for the next drop. Precise alignments trigger **Perfect** drops that preserve your block width and build a streak multiplier.

Built with pure HTML5 Canvas and vanilla JavaScript, the game scales smoothly across desktop and mobile viewports with smooth camera easing, crisp HiDPI rendering, particle slice effects, and persistent high scores stored in `localStorage`. All sound effects are synthesized locally using the Web Audio API with zero external assets or dependencies.

### Key Features

- **Precision stacking & slicing**: Overhanging edges are sheared off into directional particle bursts, while blocks dropped too thinly or completely off-target trigger a miss and end the run.
- **Perfect alignment streaks**: Dropping within the proportional alignment tolerance snaps the slab cleanly with zero width loss, a golden flash, and a rising `PERFECT xN` combo counter.
- **Escalating pace & smooth camera**: Slab speed gradually increases as the tower climbs while the camera eases smoothly to keep the active block centered.
- **Input & layout polish**: Guards against accidental double-taps, right-clicks, key repeats, and multi-touch drops, and adapts cleanly across desktop, portrait, and landscape viewports.
- **Self-contained Web Audio SFX**: Synthesized start and restart cues, ascending C-major pentatonic stack thuds, trim-proportional laser slice shear, escalating perfect-combo shimmer chords, one-time new high score fanfare, and descending game-over power-down, with a persisted mute toggle.
- **Zero external dependencies**: Pure HTML5, CSS, and vanilla JavaScript with an inline SVG favicon.

## File Structure

```text
techni-stack/
├── index.html   # Full-viewport HTML5 shell, inline SVG favicon, and styles
├── game.js      # Tower physics, camera easing, rendering, input handling, and Web Audio SFX
├── .gitignore   # Git ignore rules for local tooling and test artifacts
└── README.md    # Project documentation
```

## How to Play

1. Open `index.html` in any modern web browser (or serve the directory locally via HTTP).
2. Press **Space** / **Enter**, click, or tap on the title screen to begin.
3. Time your drop as the sliding block passes over the top of your tower to keep the overlapping surface as wide as possible.
4. Align drops closely to score **Perfect** streaks without losing block width.
5. Score 1 point per stacked block and aim to beat your persisted high score before a block misses.
6. Toggle audio at any time with **M** or the top-left mute icon.

### Controls

| Action | Keyboard | Mouse / Touch |
| --- | --- | --- |
| Start / Drop block / Play again | `Space`, `Enter`, or `NumpadEnter` | Left-click / Tap |
| Mute / Unmute SFX | `M` | Top-left Mute icon |

## Color Palette

This game strictly uses the **Sweetie 16** palette (16 colors) from [Lospec](https://lospec.com/palette-list/sweetie-16):

`#1a1c2c`, `#5d275d`, `#b13e53`, `#ef7d57`, `#ffcd75`, `#a7f070`, `#38b764`, `#257179`, `#29366f`, `#3b5dc9`, `#41a6f6`, `#73eff7`, `#f4f4f4`, `#94b0c2`, `#566c86`, `#333c57`
