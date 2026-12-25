# Tuning the tables

`tools/shotmap.ts` has a demo player play one table shape and prints ball times, hits per minute, drain positions, wedged balls, and what each flipper hits at each release time.

```bash
npx esbuild tools/shotmap.ts --bundle --platform=node --alias:@=./src --format=esm --outfile=/tmp/shotmap.mjs
node /tmp/shotmap.mjs wide 20        # wide, ultra, square or tall, then the number of balls
node /tmp/shotmap.mjs tall 20 /tmp   # also writes an outline drawing, /tmp/tall.svg
```

What we learned getting here:

- **Slings must be steep.** Shallow ones bounce the ball between them forever.
- **Ramps sit on a flipper's natural line.** A late flip leaves at about the same angle for 100 ms, so the ramp mouth is placed on that line at every table size. `tests/physics.spec.ts` checks it.
- **Kickers scatter a few degrees.** Without it, the ball can settle into a repeating path.
- **The demo player is not a person.** It flips on time but never aims. Its medians, about 20 to 90 seconds a ball, are a floor for comparison, not a target.
