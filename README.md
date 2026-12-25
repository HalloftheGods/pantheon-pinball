# Pantheon Pinball

Pinball that fills the whole screen. Pixel art, real-time lighting, and three sleeping gods to wake. A Hall of the Gods, Inc. game.

## Play

```bash
pnpm install --ignore-workspace
pnpm dev        # http://localhost:8236
```

| Action | Keyboard | Touch | Gamepad |
| :--- | :--- | :--- | :--- |
| Left flippers | ← Z A | Left half | LB, LT |
| Right flippers | → / M D | Right half | RB, RT |
| Launch | Hold Space, let go | Hold, let go | A |
| Nudge | ↑ Q E | Swipe up | Y |
| Pause | P, Esc | Pause button | Start |

Charge each realm, hit its shrine to start its mode, and finish the mode to wake its god. All three awake lights **Ascension**, a four-ball finale. Shoot whatever flashes. Rules in full: [docs/design.md](docs/design.md).

## Work on it

```bash
pnpm test && pnpm typecheck && pnpm lint && pnpm build
```

The code map is in [docs/design.md](docs/design.md#structure). How to tune the tables is in [docs/tuning.md](docs/tuning.md).

License: TOSL-1.0, see [LICENSE](LICENSE).
