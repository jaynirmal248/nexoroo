// Headless soak test: 4 AI players, hundreds of turns. Catches engine crashes and stuck states.
import { createGame, act } from '../src/engine/game';
import { nextAiAction } from '../src/engine/ai';
import type { GameState } from '../src/engine/types';

let s: GameState = createGame(
    { mode: 'classic', target: 250000, theme: 'imperial', guestGame: true, startingCash: 50000 },
    [
        { name: 'A', isAI: true, aiLevel: 'easy' },
        { name: 'B', isAI: true, aiLevel: 'medium' },
        { name: 'C', isAI: true, aiLevel: 'hard' },
        { name: 'D', isAI: true, aiLevel: 'medium' },
    ],
);

let steps = 0;
let stuck = 0;
const MAX = 4000;
while (s.phase !== 'gameOver' && steps < MAX) {
    const before = JSON.stringify([s.turnNumber, s.phase, s.pending?.kind, s.currentPlayer]);
    const a = nextAiAction(s);
    if (!a) { console.error('AI returned null action', s.phase, s.pending?.kind); break; }
    s = act(s, a);
    steps++;
    const after = JSON.stringify([s.turnNumber, s.phase, s.pending?.kind, s.currentPlayer]);
    if (before === after) {
        stuck++;
        if (stuck > 20) { console.error('STUCK at', before); break; }
    } else stuck = 0;
}
console.log(`steps=${steps} turn=${s.turnNumber} day=${s.day} phase=${s.phase} winner=${s.winner}`);
for (const p of s.players) {
    console.log(`${p.name}: cash=${Math.round(p.cash)} bank=${Math.round(p.bank)} loan=${Math.round(p.loan)} states=${p.states.length} health=${p.health} job=${p.job?.name ?? 'none'} eliminated=${p.eliminated}`);
}
console.log('--- last 12 log lines ---');
for (const l of s.log.slice(-12)) console.log(`D${l.day} [${l.kind}] ${l.text}`);

// save/load roundtrip sanity
const json = JSON.stringify(s);
const s2 = JSON.parse(json);
console.log('roundtrip ok:', JSON.stringify(s2.players.map((p: any) => p.cash)) === JSON.stringify(s.players.map(p => p.cash)));
