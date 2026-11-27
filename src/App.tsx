// App shell: setup screen <-> game screen, dispatch loop, AI driver, autosave.
import React from 'react';
import type { Action, GameState } from './engine/types';
import { act, createGame, NewPlayerSpec } from './engine/game';
import { nextAiAction } from './engine/ai';
import { recordGameResult, storage } from './storage/storage';
import { Setup } from './ui/Setup';
import { BoardImperial } from './ui/boards/BoardImperial';
import { BoardOrbit } from './ui/boards/BoardOrbit';
import { BoardAtlas } from './ui/boards/BoardAtlas';
import { ActionBar, LogPanel, PlayerCard } from './ui/Panels';
import { PendingModal } from './ui/Modals';
import { TradeBuilder } from './ui/TradeBuilder';
import { DiceOverlay } from './ui/fx';
import { TileInfo } from './ui/TileInfo';
import type { MovingInfo } from './ui/boards/common';
import { TILES } from './engine/data';

// Animation state for the visible turn flow: dice tumble, then the token steps tile to tile.
interface MoveAnim {
    player: number;
    from: number;
    path: number[];
    idx: number; // -1 until stepping starts
    phase: 'tumble' | 'settle' | 'move';
}

const AUTOSAVE_MS = 5 * 60 * 1000;

const THEME_ALIASES: Record<string, 'imperial' | 'orbit' | 'atlas'> = {
    imperial: 'imperial', orbit: 'orbit', atlas: 'atlas',
    dark: 'imperial', world: 'atlas', neon: 'orbit', // legacy demo links
};
const THEME_NAMES = { imperial: 'Imperial', orbit: 'Orbit', atlas: 'Atlas' } as const;

export default function App() {
    const [state, setState] = React.useState<GameState | null>(null);
    const [trading, setTrading] = React.useState(false);
    const [saving, setSaving] = React.useState(false);
    const [savedTick, setSavedTick] = React.useState(false);
    const recordedRef = React.useRef<string | null>(null);

    // ?demo=dark|world|neon jumps straight into a demo game (preview + testing).
    React.useEffect(() => {
        const q = new URLSearchParams(window.location.search);
        const demo = q.get('demo');
        if (!demo) return;
        const auto = q.get('auto') === '1';
        const seed = q.get('seed') ? parseInt(q.get('seed')!, 10) : undefined;
        const ticks = q.get('ticks') ? parseInt(q.get('ticks')!, 10) : 0;
        setState(s => {
            if (s) return s;
            let g = createGame(
                { mode: 'classic', target: 1000000, theme: THEME_ALIASES[demo] || 'imperial', guestGame: true, startingCash: 50000 },
                [
                    { name: 'Jay', isAI: auto, aiLevel: 'hard' },
                    { name: 'Riya', isAI: true, aiLevel: 'medium' },
                    { name: 'Arjun', isAI: true, aiLevel: 'hard' },
                    { name: 'Meera', isAI: true, aiLevel: 'easy' },
                ],
                seed,
            );
            // fast-forward: deterministic mid-game state for concept previews
            if (auto && ticks > 0) {
                for (let i = 0; i < ticks + 200; i++) {
                    const a = nextAiAction(g);
                    if (!a) break;
                    g = act(g, a);
                    if (i >= ticks && !g.pending && g.phase === 'awaitRoll') break;
                }
            }
            return g;
        });
    }, []);

    const [anim, setAnim] = React.useState<MoveAnim | null>(null);
    const [inspect, setInspect] = React.useState<number | null>(null);
    const [floaters, setFloaters] = React.useState<{ id: number; player: number; amount: number }[]>([]);
    const [banner, setBanner] = React.useState<string | null>(null);
    const prevRef = React.useRef<GameState | null>(null);
    const pendFloat = React.useRef<{ player: number; amount: number }[]>([]);
    const fid = React.useRef(0);
    const prevTurn = React.useRef<number | null>(null);

    const pushFloaters = React.useCallback((news: { player: number; amount: number }[]) => {
        const items = news.map(n => ({ id: ++fid.current, ...n }));
        setFloaters(f => [...f, ...items].slice(-4));
        items.forEach(it => setTimeout(() => setFloaters(f => f.filter(x => x.id !== it.id)), 1800));
    }, []);

    // Spot position changes (animate the walk) and cash changes (floating +/- money).
    React.useEffect(() => {
        const prev = prevRef.current;
        prevRef.current = state;
        if (!state || !prev || prev.gameId !== state.gameId) return;
        const news: { player: number; amount: number }[] = [];
        state.players.forEach((p, i) => {
            const d = p.cash - prev.players[i].cash;
            if (d !== 0) news.push({ player: p.id, amount: d });
        });
        if (news.length) {
            if (anim) pendFloat.current.push(...news);
            else pushFloaters(news);
        }
        if (anim) return;
        for (const pl of state.players) {
            const q = prev.players[pl.id];
            if (!q || q.position === pl.position) continue;
            const dist = (pl.position - q.position + TILES.length) % TILES.length;
            const path: number[] = [];
            if (dist > 0 && dist <= 12) {
                for (let i = 1; i <= dist; i++) path.push((q.position + i) % TILES.length);
            } else {
                path.push(pl.position); // teleport/card jump: one flash hop
            }
            const diceRolled = !prev.dice && !!state.dice;
            setAnim({ player: pl.id, from: q.position, path, idx: -1, phase: diceRolled ? 'tumble' : 'move' });
            break;
        }
    }, [state, anim, pushFloaters]);

    // Flush queued money floaters when the walk finishes.
    React.useEffect(() => {
        if (!anim && pendFloat.current.length) {
            pushFloaters(pendFloat.current);
            pendFloat.current = [];
        }
    }, [anim, pushFloaters]);

    // Turn banner: sweep in whenever the turn passes to someone new.
    React.useEffect(() => {
        if (!state) return;
        const tn = state.turnNumber;
        const changed = prevTurn.current !== null && prevTurn.current !== tn;
        prevTurn.current = tn;
        if (changed && state.phase !== 'gameOver') {
            const p = state.players[state.currentPlayer];
            setBanner(`${p.name}'s turn`);
            const t = setTimeout(() => setBanner(null), 1600);
            return () => clearTimeout(t);
        }
    }, [state?.turnNumber, state?.phase]);

    // Drive the animation clock.
    React.useEffect(() => {
        if (!anim || !state) return;
        const human = !state.players[anim.player].isAI;
        if (anim.phase === 'tumble') {
            const t = setTimeout(() => setAnim(a => a && { ...a, phase: 'settle' }), 800);
            return () => clearTimeout(t);
        }
        if (anim.phase === 'settle') {
            const t = setTimeout(() => setAnim(a => a && { ...a, phase: 'move', idx: -1 }), 450);
            return () => clearTimeout(t);
        }
        const stepMs = human ? 150 : 95;
        if (anim.idx < anim.path.length - 1) {
            const t = setTimeout(() => setAnim(a => a && { ...a, idx: a.idx + 1 }), anim.idx === -1 ? 60 : stepMs);
            return () => clearTimeout(t);
        }
        const t = setTimeout(() => setAnim(null), 240);
        return () => clearTimeout(t);
    }, [anim, state]);

    const dispatch = React.useCallback((a: Action) => {
        if (anim) return; // let the visible turn finish before the next action
        setState(s => (s ? act(s, a) : s));
    }, [anim]);

    // AI driver: whenever it's an AI's turn, keep stepping its actions with a beat.
    // Card results linger so you can read what the computer drew.
    React.useEffect(() => {
        if (!state || state.phase === 'gameOver' || anim) return;
        const p = state.players[state.currentPlayer];
        if (!p.isAI) return;
        const pend = state.pending;
        const delay = pend?.kind === 'result' && pend.deck ? 2100
            : pend?.kind === 'result' || pend?.kind === 'none' ? 1300
            : pend ? 1000 : 900;
        const t = setTimeout(() => {
            const a = nextAiAction(state);
            if (a) dispatch(a);
        }, delay);
        return () => clearTimeout(t);
    }, [state, dispatch, anim]);

    // Autosave every 5 minutes (not for guest games).
    React.useEffect(() => {
        if (!state || state.settings.guestGame) return;
        const t = setInterval(() => {
            setState(s => {
                if (s && !s.settings.guestGame && s.phase !== 'gameOver') {
                    storage.save(s, undefined).then(() => setSavedTick(true));
                }
                return s;
            });
        }, AUTOSAVE_MS);
        return () => clearInterval(t);
    }, [state?.gameId, state?.settings.guestGame]);

    // Record profile stats once on game over.
    React.useEffect(() => {
        if (state?.phase === 'gameOver' && recordedRef.current !== state.gameId) {
            recordedRef.current = state.gameId;
            recordGameResult(storage, state);
        }
    }, [state?.phase]);

    if (!state) {
        return (
            <Setup
                onStart={(settings, players: NewPlayerSpec[]) => setState(createGame(settings, players))}
                onLoad={async id => {
                    const s = await storage.load(id);
                    if (s) setState(s);
                }}
            />
        );
    }

    const theme = state.settings.theme;
    const boardKind = new URLSearchParams(window.location.search).get('board') || theme;

    // Board shows the animated position of the moving token; everything else reads real state.
    let moving: MovingInfo | null = null;
    let view = state;
    if (anim) {
        const pos = anim.phase === 'move' && anim.idx >= 0 ? anim.path[anim.idx] : anim.from;
        moving = { player: anim.player, tile: pos };
        view = { ...state, players: state.players.map(p => p.id === anim.player ? { ...p, position: pos } : p) };
    }

    return (
        <div className={`game theme-${theme}`}>
            <header className="game-header">
                <span className="game-logo">NEXORO</span>
                <span className="game-meta">
                    {state.settings.mode === 'classic' ? `Classic - target ${state.settings.target.toLocaleString('en-US')}` : 'Continuous'}
                    {' - '}{THEME_NAMES[theme]}
                </span>
                <button className="btn btn-sm" onClick={() => { if (confirm('Quit to menu? Unsaved progress is lost.')) setState(null); }}>Menu</button>
            </header>
            <div className="game-grid">
                <aside className="side side-left">
                    {state.players.map(p => <PlayerCard key={p.id} s={state} p={p} />)}
                </aside>
                <main className="board-wrap">
                    {boardKind === 'orbit' ? <BoardOrbit s={view} moving={moving} onTile={setInspect} />
                        : boardKind === 'atlas' ? <BoardAtlas s={view} moving={moving} onTile={setInspect} />
                            : <BoardImperial s={view} moving={moving} onTile={setInspect} />}
                    {banner && <div className="turn-banner">{banner}</div>}
                    {floaters.length > 0 && (
                        <div className="floaters">
                            {floaters.map(f => {
                                const pl = state.players[f.player];
                                return (
                                    <div key={f.id} className={`floater ${f.amount >= 0 ? 'floater-plus' : 'floater-minus'}`}>
                                        <span className="floater-dot" style={{ background: pl.color }} />
                                        {pl.name} {f.amount >= 0 ? '+' : ''}{f.amount.toLocaleString('en-US')}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                    {anim && anim.phase !== 'move' && (
                        <DiceOverlay
                            name={state.players[anim.player].name}
                            color={state.players[anim.player].color}
                            final={state.dice}
                            tumbling={anim.phase === 'tumble'} />
                    )}
                    <ActionBar s={state} dispatch={dispatch} busy={!!anim} onTrade={() => setTrading(true)} saving={saving}
                        onSave={async () => {
                            setSaving(true);
                            await storage.save(state);
                            setSaving(false);
                            setSavedTick(true);
                            setTimeout(() => setSavedTick(false), 2500);
                        }} />
                    {savedTick && <div className="saved-tick">Saved</div>}
                </main>
                <aside className="side side-right">
                    <LogPanel s={state} />
                </aside>
            </div>
            {!anim && <PendingModal s={state} dispatch={dispatch} />}
            {inspect !== null && <TileInfo s={state} tileId={inspect} onClose={() => setInspect(null)} />}
            {trading && !anim && <TradeBuilder s={state} dispatch={dispatch} close={() => setTrading(false)} />}
        </div>
    );
}
