# Pantheon Pinball: design

**Intent.** A pinball game that fills the whole screen instead of a tall strip, in pixel art with modern lighting, that is fun within ten seconds of starting. Part of the Hall of the Gods arcade family.

## Approaches considered

| Approach | Trade-off | Verdict |
| :--- | :--- | :--- |
| Table designed for widescreen, plus a separate upright phone table | Two layouts to build and tune | **Chosen** |
| Classic tall table with scenery either side | Easy, but it is the narrow strip we set out to avoid | No |
| Scrolling table larger than the screen | The player loses sight of the shots | No |

Approved by Xopher on 2026-12-25, along with the public repo. Deploying and listing it in the Hall arcade come later.

## The table

- Three realms on one table: **Storm** (Zeus, left), **Sun** (Ra, centre), **Underworld** (Hades, right).
- Widescreen has two flipper pairs with a temple between them, and an upper flipper on each side. All flippers share two buttons.
- The upright table has one flipper pair and the same realms stacked.
- The layouts are parametric: the table stretches with the screen, within limits, and scenery fills the rest.
- Two wire ramps cross the table and feed the far inlane. Orbits run under one long arch, so a hard shot loops the whole screen.

## Rules

- Three balls. Ball save after every launch. A kickback guards each outlane once per ball and relights with the SOUL targets.
- Each realm charges by hitting its things: bumpers and spinners (Storm), sun targets and ramps (Sun), soul targets (Underworld).
- A charged realm lights its shrine. Hitting the shrine wakes the god and starts a timed mode:
  - **Thunderhead** (Zeus): bumpers pay big and call lightning.
  - **Solar Flare** (Ra): ramps and orbits pay a value that counts down.
  - **Harrowing** (Hades): two balls, collect souls from the targets.
- All three awake lights **Ascension**: a four-ball finale where every major shot is a jackpot.
- Major shots within a few seconds of each other build a combo that multiplies them.
- The three top lanes raise the multiplier. Flippers move the lit lanes.
- Nudging helps. Too much of it tilts.

## Structure

- `src/core`: physics. Fixed 960 Hz steps, circle against segments, circles and moving flippers. No browser APIs.
- `src/table`: the two parametric layouts. Geometry only.
- `src/game`: rules, modes, demo player, high scores.
- `src/render`: pixel painter, dynamic layer, effects, WebGL2 lighting and bloom.
- `src/audio`: synthesised effects and layered music. No audio files.
- `src/ui`: Vue menus.

## Non-goals for now

Online leaderboards, deployment, the Hall arcade listing, extra tables.
