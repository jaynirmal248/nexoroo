# NEXORO v1

Jay's world board game: 12 countries, 60 states, one real-life economy. Fully local and offline - no Firebase, no login.

## Run it

```bash
npm install
npm run dev        # play at http://localhost:5173
npm run build      # production bundle in dist/ (static, works offline once loaded)
```

## What's inside

- **Board** - 3 rings in one spiral path: outer (cheap) -> middle -> center (rich), back to Start. One pass of Start = one in-game day. 60 states + special tiles: Bank, Tax Office, University, Casino, 3 Airports, Stock Exchange, Court, City Hospital, Foryn and Zephyr decks.
- **3 board themes** - Imperial (premium casino-table loops), Orbit (glowing deep-space rings), Atlas (world-map territories). Picked at game creation, locked for that game.
- **Visible game-feel** - tumbling dice overlay on every roll, tokens step tile to tile with a highlight on the current tile, big Foryn/Zephyr card pop-ups (tap to dismiss for you, auto for the computer), and paced turns so every action plays out on screen.
- **Economy** - cash + bank (1%/day interest), loans (3%/day, max 50% of net worth, seizure past 80%), salary / living cost / insurance / stocks with daily moving prices / taxes / inflation events.
- **Careers** - random starter job, promotions every 5 days, 6 degrees at the University (study = lost turns).
- **Health** - drains only after a hospital exists on the board. Hospitals heal by level cap; owners set the fee.
- **Court + jail** - fines become cases: pay, fight (dice roll, lawyers win easier), or refuse (jail). Bail leaves early. Assets frozen during jail/cases.
- **Cards** - full 40-card Foryn deck (personal) + 15-card Zephyr deck (world events), exactly per the locked spec doc.
- **Players** - 2-4, pass-and-play humans + computer (easy/medium/hard), any mix.
- **Modes** - Classic (bankrupt-all or net-worth target) and Continuous (no elimination, loans to fight back).
- **Saves** - manual Save + autosave every 5 min, 3 latest snapshots kept, exact-state restore. Guest games skip saving. Profiles track wins, biggest empire, total earned across games.

## Architecture

- `src/engine/` - pure game logic, no React. `GameState` is plain JSON (saves are snapshots).
  - `data.ts` - every number from the locked spec doc (states, buildings, careers, cards, fees).
  - `game.ts` / `actions.ts` / `actions2.ts` / `cards.ts` / `economy.ts` - turn flow and rules.
  - `ai.ts` - computer players.
- `src/storage/storage.ts` - `StorageProvider` interface + `LocalProvider` (localStorage).
  **Firebase later:** implement `StorageProvider` against Firestore and swap one line (`export const storage`). No gameplay code changes.
- `src/ui/` - React components (board SVG, panels, modals). Themes in `src/styles.css`.

## Testing

```bash
npx esbuild test/sim.ts --bundle --format=cjs --outfile=/tmp/sim.cjs && node /tmp/sim.cjs   # 4-AI soak test
node test/ui.cjs        # browser flow test (needs dist/ served on :8124)
node test/saveload.cjs  # save/load round trip
```

## Preview shortcut

`?demo=dark|world|neon` starts a demo game immediately; add `&auto=1` to watch the AI play itself.
