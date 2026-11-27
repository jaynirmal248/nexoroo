// Player HUD, action bar, and game log.
import React from 'react';
import type { Action, GameState, Player } from '../engine/types';
import { salaryOf } from '../engine/economy';
import { netWorthWithStocks } from '../engine/util';
import { fmt } from '../engine/data';

export function PlayerCard({ s, p }: { s: GameState; p: Player }) {
    const nw = netWorthWithStocks(s, p);
    const active = s.players[s.currentPlayer]?.id === p.id && s.phase !== 'gameOver';
    return (
        <div className={`pcard${active ? ' pcard-active' : ''}${p.eliminated ? ' pcard-out' : ''}`}>
            <div className="pcard-head">
                <span className="pcard-dot" style={{ background: p.color }} />
                <span className="pcard-name">{p.name}</span>
                {p.isAI && <span className="pcard-ai">{p.aiLevel}</span>}
                {p.inJail && <span className="pcard-jail">JAIL</span>}
                {p.missedTurns > 0 && !p.inJail && <span className="pcard-miss">out {p.missedTurns}</span>}
            </div>
            <div className="pcard-money">
                <div><label>Cash</label><b>{fmt(p.cash)}</b></div>
                <div><label>Bank</label><b>{fmt(p.bank)}</b></div>
                <div><label>Loan</label><b className={p.loan > 0 ? 'neg' : ''}>{fmt(p.loan)}</b></div>
                <div><label>Worth</label><b>{fmt(nw)}</b></div>
            </div>
            <div className="pcard-row">
                <span>{p.job ? `${p.job.name} r${p.job.rank} (${fmt(salaryOf(p))}/d)` : 'Unemployed'}</span>
                <span>{p.states.length} states</span>
            </div>
            <div className="pcard-row small">
                {p.degrees.length > 0 && <span title="Degrees">{p.degrees.join(', ')}</span>}
                {p.insurance !== 'none' && <span title="Insurance">{p.insurance === 'total' ? 'Total Cover' : p.insurance === 'health' ? 'Health Cover' : 'Asset Cover'}</span>}
            </div>
            <div className="healthbar" title={`Health ${p.health}`}>
                <div className="healthbar-fill" style={{ width: `${p.health}%`, background: p.health > 50 ? 'var(--good)' : p.health > 25 ? 'var(--warn)' : 'var(--bad)' }} />
            </div>
        </div>
    );
}

export function ActionBar({ s, dispatch, onTrade, onSave, saving, busy }: {
    s: GameState;
    dispatch: (a: Action) => void;
    onTrade: () => void;
    onSave: () => void;
    saving: boolean;
    busy?: boolean;
}) {
    const p = s.players[s.currentPlayer];
    const human = !p.isAI;
    const canAct = human && !p.eliminated && s.phase !== 'gameOver';
    const idle = canAct && (s.phase === 'awaitRoll' || s.phase === 'awaitEndTurn') && !s.pending;
    return (
        <div className="actionbar">
            {s.phase === 'gameOver' ? (
                <div className="winner-banner">
                    {s.winner !== null ? `${s.players[s.winner].name} WINS!` : 'Game over'}
                </div>
            ) : (
                <>
                    <div className="actionbar-turn">
                        {human ? `${p.name}'s turn` : `${p.name} (${p.aiLevel}) is thinking...`}
                    </div>
                    <div className="actionbar-btns">
                        {canAct && s.phase === 'awaitRoll' && (
                            <button className="btn btn-primary" disabled={busy} onClick={() => dispatch({ type: 'roll' })}>Roll dice</button>
                        )}
                        {canAct && s.phase === 'awaitEndTurn' && (
                            <button className="btn btn-primary" disabled={busy} onClick={() => dispatch({ type: 'endTurn' })}>End turn</button>
                        )}
                        {idle && s.hospitalBuilt && p.health < 100 && s.phase === 'awaitRoll' && (
                            <button className="btn" onClick={() => dispatch({ type: 'hospitalTravel' })}
                                title="Spend this turn travelling to a hospital: heal to 100, stay on this tile">Hospital trip</button>
                        )}
                        {idle && s.players.filter(x => !x.eliminated).length > 1 && (
                            <button className="btn" disabled={busy} onClick={onTrade}>Trade</button>
                        )}
                        {!s.settings.guestGame && (
                            <button className="btn" onClick={onSave} disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}

export function LogPanel({ s }: { s: GameState }) {
    const ref = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => {
        ref.current?.scrollTo({ top: ref.current.scrollHeight });
    }, [s.log.length]);
    return (
        <div className="logpanel" ref={ref}>
            {s.log.map((l, i) => (
                <div key={i} className={`logline log-${l.kind}`}>
                    <span className="log-day">D{l.day}</span> {l.text}
                </div>
            ))}
        </div>
    );
}
