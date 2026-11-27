// Compose a trade with any other player (human or AI).
import React from 'react';
import type { Action, GameState, TradePayload } from '../engine/types';
import { STATES, STOCKS, fmt } from '../engine/data';
import { Modal } from './Modals';
import { tradeValid } from '../engine/actions2';

const EMPTY: TradePayload = { giveCash: 0, giveStates: [], giveStocks: {}, wantCash: 0, wantStates: [], wantStocks: {} };

export function TradeBuilder({ s, dispatch, close }: { s: GameState; dispatch: (a: Action) => void; close: () => void }) {
    const me = s.players[s.currentPlayer];
    const others = s.players.filter(x => x.id !== me.id && !x.eliminated);
    const [to, setTo] = React.useState(others[0]?.id ?? -1);
    const [offer, setOffer] = React.useState<TradePayload>(EMPTY);
    if (to < 0) return null;
    const them = s.players[to];

    const toggle = (side: 'giveStates' | 'wantStates', id: number) =>
        setOffer(o => ({ ...o, [side]: o[side].includes(id) ? o[side].filter(x => x !== id) : [...o[side], id] }));
    const stockQty = (side: 'giveStocks' | 'wantStocks', sym: string, delta: number) =>
        setOffer(o => {
            const cur = o[side][sym] ?? 0;
            const next = Math.max(0, cur + delta);
            const stocks = { ...o[side] };
            if (next === 0) delete stocks[sym]; else stocks[sym] = next;
            return { ...o, [side]: stocks };
        });

    const err = tradeValid(s, me.id, to, offer);
    const ownedStates = (p: typeof me) => p.states;
    const ownedStocks = (p: typeof me) => Object.entries(p.stocks).filter(([, q]) => q > 0);

    return (
        <Modal wide>
            <h2>Trade</h2>
            <div className="btn-row">
                {others.map(x => (
                    <button key={x.id} className={`btn${to === x.id ? ' btn-on' : ''}`} onClick={() => { setTo(x.id); setOffer(EMPTY); }}>
                        {x.name}{x.isAI ? ` (${x.aiLevel})` : ''}
                    </button>
                ))}
            </div>
            <div className="trade-cols">
                <div>
                    <h3>You give</h3>
                    <label>Cash <input type="number" min={0} className="num-input" value={offer.giveCash}
                        onChange={e => setOffer(o => ({ ...o, giveCash: Math.max(0, Number(e.target.value)) }))} /></label>
                    <div className="trade-list">
                        {ownedStates(me).map(id => (
                            <button key={id} className={`btn btn-sm${offer.giveStates.includes(id) ? ' btn-on' : ''}`}
                                onClick={() => toggle('giveStates', id)}>{STATES[id].name}</button>
                        ))}
                        {ownedStocks(me).map(([sym, q]) => (
                            <span key={sym} className="trade-stock">
                                {sym} x{offer.giveStocks[sym] ?? 0}/{q}
                                <button className="btn btn-sm" onClick={() => stockQty('giveStocks', sym, 1)}>+</button>
                                <button className="btn btn-sm" onClick={() => stockQty('giveStocks', sym, -1)}>-</button>
                            </span>
                        ))}
                    </div>
                </div>
                <div>
                    <h3>{them.name} gives</h3>
                    <label>Cash <input type="number" min={0} className="num-input" value={offer.wantCash}
                        onChange={e => setOffer(o => ({ ...o, wantCash: Math.max(0, Number(e.target.value)) }))} /></label>
                    <div className="trade-list">
                        {ownedStates(them).map(id => (
                            <button key={id} className={`btn btn-sm${offer.wantStates.includes(id) ? ' btn-on' : ''}`}
                                onClick={() => toggle('wantStates', id)}>{STATES[id].name}</button>
                        ))}
                        {ownedStocks(them).map(([sym, q]) => (
                            <span key={sym} className="trade-stock">
                                {sym} x{offer.wantStocks[sym] ?? 0}/{q}
                                <button className="btn btn-sm" onClick={() => stockQty('wantStocks', sym, 1)}>+</button>
                                <button className="btn btn-sm" onClick={() => stockQty('wantStocks', sym, -1)}>-</button>
                            </span>
                        ))}
                    </div>
                </div>
            </div>
            {err && <p className="neg">{err}</p>}
            <div className="btn-row">
                <button className="btn btn-primary" disabled={!!err} onClick={() => { dispatch({ type: 'trade', to, offer }); close(); }}>
                    {them.isAI ? 'Offer to AI' : `Offer to ${them.name}`}
                </button>
                <button className="btn" onClick={close}>Cancel</button>
            </div>
        </Modal>
    );
}
