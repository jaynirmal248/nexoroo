// Game creation: players (humans + AI), mode, theme, guest toggle, save loading, profiles.
import React from 'react';
import type { AiLevel, GameMode, GameState, Profile, SaveMeta, ThemeId } from '../engine/types';
import { STARTING_CASH, fmt } from '../engine/data';
import type { NewPlayerSpec } from '../engine/game';
import { storage } from '../storage/storage';
import { Modal } from './Modals';

interface Row { name: string; kind: 'human' | 'ai'; aiLevel: AiLevel }

const THEMES: { id: ThemeId; name: string; blurb: string }[] = [
    { id: 'imperial', name: 'Imperial', blurb: 'Classic board-game shape, elevated - enamel tiles, gold trim, real depth.' },
    { id: 'orbit', name: 'Orbit', blurb: 'Three glowing rings in deep space. Feels huge, nothing like Monopoly.' },
    { id: 'atlas', name: 'Atlas', blurb: 'A world map of countries, landmark pins and a gold trade route.' },
];

export function Setup({ onStart, onLoad }: { onStart: (settings: any, players: NewPlayerSpec[]) => void; onLoad: (id: string) => void }) {
    const [rows, setRows] = React.useState<Row[]>([
        { name: 'Player 1', kind: 'human', aiLevel: 'medium' },
        { name: 'Computer', kind: 'ai', aiLevel: 'medium' },
    ]);
    const [mode, setMode] = React.useState<GameMode>('classic');
    const [target, setTarget] = React.useState(1000000);
    const [theme, setTheme] = React.useState<ThemeId>('imperial');
    const [guest, setGuest] = React.useState(false);
    const [saves, setSaves] = React.useState<SaveMeta[]>([]);
    const [profiles, setProfiles] = React.useState<Profile[]>([]);
    const [showProfiles, setShowProfiles] = React.useState(false);

    React.useEffect(() => {
        storage.listSaves().then(setSaves);
        storage.listProfiles().then(setProfiles);
    }, []);

    const knownNames = profiles.map(p => p.name);
    const update = (i: number, patch: Partial<Row>) => setRows(r => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    const [startErr, setStartErr] = React.useState('');
    const tryStart = () => {
        if (rows.length < 2) { setStartErr('Add at least 2 players.'); return; }
        if (!rows.every(r => r.name.trim().length > 0)) { setStartErr('Every player needs a name.'); return; }
        setStartErr('');
        onStart({ mode, target, theme, guestGame: guest, startingCash: STARTING_CASH },
            rows.map(r => ({ name: r.name.trim(), isAI: r.kind === 'ai', aiLevel: r.aiLevel })));
    };

    return (
        <div className={`setup theme-${theme}`}>
            <h1 className="setup-logo">NEXORO</h1>
            <p className="setup-tag">12 countries. 60 states. One real economy.</p>

            <section className="setup-block">
                <h2>Players (2-4)</h2>
                {rows.map((r, i) => (
                    <div key={i} className="setup-player">
                        <input value={r.name} list="known-names" onChange={e => update(i, { name: e.target.value })} placeholder={`Player ${i + 1}`} />
                        <datalist id="known-names">{knownNames.map(n => <option key={n} value={n} />)}</datalist>
                        <select value={r.kind} onChange={e => update(i, { kind: e.target.value as 'human' | 'ai' })}>
                            <option value="human">Human</option>
                            <option value="ai">Computer</option>
                        </select>
                        {r.kind === 'ai' && (
                            <select value={r.aiLevel} onChange={e => update(i, { aiLevel: e.target.value as AiLevel })}>
                                <option value="easy">Easy</option>
                                <option value="medium">Medium</option>
                                <option value="hard">Hard</option>
                            </select>
                        )}
                        {rows.length > 2 && <button className="btn btn-sm" onClick={() => setRows(x => x.filter((_, j) => j !== i))}>x</button>}
                    </div>
                ))}
                {rows.length < 4 && <button className="btn" onClick={() => setRows(x => [...x, { name: `Player ${x.length + 1}`, kind: 'human', aiLevel: 'medium' }])}>+ Add player</button>}
                <p className="muted">Pass-and-play on this device, any mix of humans and computer players.</p>
            </section>

            <section className="setup-block">
                <h2>Mode</h2>
                <div className="btn-row">
                    <button className={`btn${mode === 'classic' ? ' btn-on' : ''}`} onClick={() => setMode('classic')}>Classic</button>
                    <button className={`btn${mode === 'continuous' ? ' btn-on' : ''}`} onClick={() => setMode('continuous')}>Continuous</button>
                </div>
                {mode === 'classic' ? (
                    <p className="muted">Win by bankrupting everyone or reaching the net-worth target:
                        <select value={target} onChange={e => setTarget(Number(e.target.value))}>
                            <option value={250000}>250,000</option>
                            <option value={500000}>500,000</option>
                            <option value={1000000}>1,000,000</option>
                            <option value={10000000}>10,000,000</option>
                        </select>
                    </p>
                ) : (
                    <p className="muted">No elimination. Broke players take bank loans and fight back. The game saves and resumes any day.</p>
                )}
            </section>

            <section className="setup-block">
                <h2>Board theme (locked once the game starts)</h2>
                <div className="theme-row">
                    {THEMES.map(t => (
                        <button key={t.id} className={`theme-card theme-${t.id}${theme === t.id ? ' theme-on' : ''}`} onClick={() => setTheme(t.id)}>
                            <b>{t.name}</b>
                            <span>{t.blurb}</span>
                        </button>
                    ))}
                </div>
            </section>

            <section className="setup-block">
                <label className="guest-toggle">
                    <input type="checkbox" checked={guest} onChange={e => setGuest(e.target.checked)} />
                    Guest game - play only, no saves or stats
                </label>
            </section>

            <div className="start-wrap">
                <button className="start-btn" onClick={tryStart}>
                Start game
                </button>
                {startErr && <div className="start-err">{startErr}</div>}
            </div>

            {saves.length > 0 && (
                <section className="setup-block">
                    <h2>Load a saved game</h2>
                    {saves.map(sv => (
                        <div key={sv.id} className="save-row">
                            <span>{sv.name} <span className="muted">({sv.mode}, day {sv.day}, {new Date(sv.savedAt).toLocaleString()})</span></span>
                            <button className="btn btn-sm" onClick={() => onLoad(sv.id)}>Load</button>
                        </div>
                    ))}
                </section>
            )}

            {profiles.length > 0 && (
                <section className="setup-block">
                    <button className="btn" onClick={() => setShowProfiles(x => !x)}>{showProfiles ? 'Hide' : 'Show'} player profiles</button>
                    {showProfiles && (
                        <table className="stock-table">
                            <thead><tr><th>Name</th><th>Games</th><th>Wins</th><th>Biggest empire</th><th>Total earned</th></tr></thead>
                            <tbody>
                                {profiles.map(p => (
                                    <tr key={p.name}><td>{p.name}</td><td>{p.gamesPlayed}</td><td>{p.wins}</td><td>{fmt(p.biggestEmpire)}</td><td>{fmt(p.totalEarned)}</td></tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </section>
            )}
        </div>
    );
}
