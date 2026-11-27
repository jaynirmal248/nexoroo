// Modals part 2: bank, university, stock exchange, hospital, build, picks, teleport, trade offer.
import React from 'react';
import type { Action, GameState, InsuranceKind } from '../engine/types';
import {
    DEGREES, INSURANCE, STATES, STOCKS, CHECKUP_COST, TREATMENT_COST, SURGERY_COST,
    HOSPITAL_HEAL_CAP, LOAN_MAX_NETWORTH_FRAC, fmt,
} from '../engine/data';
import { buildOptions } from '../engine/actions2';
import { jobsAvailable } from '../engine/economy';
import { hasEffect, netWorth } from '../engine/util';
import { Modal } from './Modals';

export function BankModal({ s, dispatch }: { s: GameState; dispatch: (a: Action) => void }) {
    const p = s.players[s.currentPlayer];
    const [amt, setAmt] = React.useState(1000);
    const maxLoan = Math.max(0, Math.floor(LOAN_MAX_NETWORTH_FRAC * Math.max(0, netWorth(p))) - p.loan);
    return (
        <Modal wide>
            <h2>Bank</h2>
            <p className="muted">Cash {fmt(p.cash)} - Bank {fmt(p.bank)} (+1%/day) - Loan {fmt(p.loan)} (3%/day)</p>
            <input type="number" min={0} value={amt} onChange={e => setAmt(Math.max(0, Number(e.target.value)))} className="num-input" />
            <div className="btn-row">
                <button className="btn" onClick={() => dispatch({ type: 'bank', op: 'deposit', amount: amt })}>Deposit</button>
                <button className="btn" onClick={() => dispatch({ type: 'bank', op: 'withdraw', amount: amt })}>Withdraw</button>
                <button className="btn" disabled={maxLoan < 2000} onClick={() => dispatch({ type: 'bank', op: 'loan', amount: amt })}>Loan (max {fmt(maxLoan)})</button>
                <button className="btn" disabled={p.loan <= 0} onClick={() => dispatch({ type: 'bank', op: 'repay', amount: amt })}>Repay</button>
            </div>
            <h3>Insurance</h3>
            <div className="btn-row">
                {(Object.keys(INSURANCE) as (keyof typeof INSURANCE)[]).map(k => (
                    <button key={k} className={`btn${p.insurance === k ? ' btn-on' : ''}`}
                        onClick={() => dispatch({ type: 'insurance', kind: k as InsuranceKind })}>
                        {INSURANCE[k].name} {fmt(INSURANCE[k].perDay)}/d
                    </button>
                ))}
                {p.insurance !== 'none' && <button className="btn" onClick={() => dispatch({ type: 'insurance', kind: 'none' })}>Cancel</button>}
            </div>
            <div className="btn-row"><button className="btn btn-primary" onClick={() => dispatch({ type: 'bankDone' })}>Done</button></div>
        </Modal>
    );
}

export function UniversityModal({ s, dispatch }: { s: GameState; dispatch: (a: Action) => void }) {
    const p = s.players[s.currentPlayer];
    const priceOf = (base: number) => {
        let price = base;
        if (hasEffect(s, 'Education Drive')) price = Math.round(price * 0.75);
        if (p.heldCards.includes('Scholarship')) price = Math.round(price * 0.5);
        return price;
    };
    return (
        <Modal wide>
            <h2>University</h2>
            <p className="muted">Degrees unlock careers for good. Study time is lost turns. Held: {p.degrees.join(', ') || 'none'}</p>
            <div className="btn-col">
                {DEGREES.map(d => {
                    const price = priceOf(d.price);
                    const owned = p.degrees.includes(d.name);
                    return (
                        <button key={d.name} className="btn btn-block" disabled={owned || p.cash + p.bank < price}
                            onClick={() => dispatch({ type: 'degree', name: d.name })}>
                            {owned ? '✓ ' : ''}{d.name} - {fmt(price)} - study {d.studyTurns} turn{d.studyTurns > 1 ? 's' : ''} -
                            unlocks {d.jobs.map(j => `${j.name} (${fmt(j.pay[0])}-${fmt(j.pay[2])}/d)`).join(', ')}
                        </button>
                    );
                })}
                <button className="btn" onClick={() => dispatch({ type: 'degreeSkip' })}>Leave</button>
            </div>
        </Modal>
    );
}

export function StockModal({ s, dispatch }: { s: GameState; dispatch: (a: Action) => void }) {
    const p = s.players[s.currentPlayer];
    const [qty, setQty] = React.useState(1);
    return (
        <Modal wide>
            <h2>Stock Exchange</h2>
            <p className="muted">Prices move every in-game day. Cash {fmt(p.cash)}</p>
            <input type="number" min={1} value={qty} onChange={e => setQty(Math.max(1, Math.floor(Number(e.target.value))))} className="num-input" />
            <table className="stock-table">
                <thead><tr><th>Stock</th><th>Price</th><th>Trend</th><th>Held</th><th></th></tr></thead>
                <tbody>
                    {STOCKS.map(def => {
                        const st = s.stocks[def.symbol];
                        const base = st.history[0];
                        const delta = ((st.price - base) / base) * 100;
                        const held = p.stocks[def.symbol] ?? 0;
                        return (
                            <tr key={def.symbol}>
                                <td>{def.name} ({def.symbol})</td>
                                <td>{fmt(st.price)}</td>
                                <td className={delta >= 0 ? 'pos' : 'neg'}>{delta >= 0 ? '+' : ''}{delta.toFixed(1)}%</td>
                                <td>{held}</td>
                                <td>
                                    <button className="btn btn-sm" disabled={p.cash + p.bank < st.price * qty} onClick={() => dispatch({ type: 'stock', op: 'buy', symbol: def.symbol, qty })}>Buy</button>
                                    <button className="btn btn-sm" disabled={held < qty} onClick={() => dispatch({ type: 'stock', op: 'sell', symbol: def.symbol, qty })}>Sell</button>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            <div className="btn-row"><button className="btn btn-primary" onClick={() => dispatch({ type: 'stockDone' })}>Done</button></div>
        </Modal>
    );
}

export function HospitalModal({ s, dispatch }: { s: GameState; dispatch: (a: Action) => void }) {
    const p = s.players[s.currentPlayer];
    const pend = s.pending;
    if (pend?.kind !== 'hospital') return null;
    let healCap = 100, owner = null as null | number, feeMult = 1, level = 0;
    if (pend.stateId !== null) {
        owner = s.stateOwners[pend.stateId];
        const b = owner !== null ? s.players[owner].buildings[pend.stateId]?.special : undefined;
        if (b?.type === 'hospital') { healCap = HOSPITAL_HEAL_CAP[b.level - 1]; feeMult = b.feeMult ?? 1; level = b.level; }
    }
    const costOf = (base: number) => {
        let c = Math.round(base * feeMult);
        if (hasEffect(s, 'Epidemic')) c *= 2;
        if (owner === p.id) c = Math.round(c / 2);
        if (p.insurance === 'health' || p.insurance === 'total') c = Math.round(c * 0.3);
        return c;
    };
    const name = pend.stateId === null ? 'City Hospital' : `${STATES[pend.stateId].name} Hospital (L${level}, heals to ${healCap})`;
    return (
        <Modal>
            <h2>{name}</h2>
            <p className="muted">Health {p.health}/100.{owner !== null && owner !== p.id ? ` Fees go to ${s.players[owner!].name}.` : ''} {owner === p.id && 'Owner discount: half price.'}</p>
            <div className="btn-col">
                <button className="btn btn-block" onClick={() => dispatch({ type: 'hospital', treatment: 'checkup' })}>Checkup +30 - {fmt(costOf(CHECKUP_COST))}</button>
                <button className="btn btn-block" onClick={() => dispatch({ type: 'hospital', treatment: 'full' })}>Full treatment (to {healCap}) - {fmt(costOf(TREATMENT_COST))}</button>
                <button className="btn btn-block" onClick={() => dispatch({ type: 'hospital', treatment: 'surgery' })}>Surgery (to 100) - {fmt(costOf(SURGERY_COST))}</button>
                <button className="btn" onClick={() => dispatch({ type: 'hospital', treatment: 'leave' })}>Walk away</button>
            </div>
        </Modal>
    );
}

export function BuildModal({ s, dispatch }: { s: GameState; dispatch: (a: Action) => void }) {
    const p = s.players[s.currentPlayer];
    const pend = s.pending;
    if (pend?.kind !== 'build') return null;
    const st = STATES[pend.stateId];
    const opts = buildOptions(s, pend.stateId);
    const b = p.buildings[pend.stateId];
    const isHospital = b?.special?.type === 'hospital';
    return (
        <Modal wide>
            <h2>{st.name}</h2>
            <p className="muted">{st.country} - rent {fmt(st.rent)}.
                {opts.length === 0 ? ' Own all 5 states of the country to build here.' : ''}</p>
            {b?.rent && <p className="muted">Built: {b.rent.type} L{b.rent.level}{b.special ? ` + ${b.special.type} L${b.special.level}` : ''}</p>}
            <div className="btn-col">
                {opts.map(o => (
                    <button key={o.key} className="btn btn-block" disabled={p.cash + p.bank < o.cost}
                        onClick={() => dispatch({ type: 'build', stateId: pend.stateId, building: o.key })}>
                        {o.label} - {fmt(o.cost)}
                    </button>
                ))}
            </div>
            {isHospital && (
                <>
                    <h3>Treatment fee</h3>
                    <div className="btn-row">
                        {[0.5, 1, 1.5, 2].map(m => (
                            <button key={m} className={`btn${(b!.special!.feeMult ?? 1) === m ? ' btn-on' : ''}`}
                                onClick={() => dispatch({ type: 'setFee', stateId: pend.stateId, mult: m })}>{m}x</button>
                        ))}
                    </div>
                </>
            )}
            <div className="btn-row"><button className="btn btn-primary" onClick={() => dispatch({ type: 'build', stateId: pend.stateId, building: 'skip' })}>Done</button></div>
        </Modal>
    );
}

export function PickModals({ s, dispatch }: { s: GameState; dispatch: (a: Action) => void }) {
    const p = s.players[s.currentPlayer];
    const pend = s.pending;
    if (!pend) return null;
    if (pend.kind === 'pickJob') {
        const jobs = jobsAvailable(p);
        return (
            <Modal>
                <h2>Pick a new job</h2>
                <p className="muted">You were laid off. Any job you qualify for:</p>
                <div className="btn-col">
                    {jobs.map(j => (
                        <button key={j.name} className="btn btn-block" onClick={() => dispatch({ type: 'pickJob', jobName: j.name })}>
                            {j.name} - {fmt(j.pay[0])}/day to start
                        </button>
                    ))}
                </div>
            </Modal>
        );
    }
    if (pend.kind === 'pickPlayer') {
        return (
            <Modal>
                <h2>Partner Offer</h2>
                <p className="muted">Pick one player - you both collect {fmt(pend.amount)}.</p>
                <div className="btn-col">
                    {s.players.filter(x => x.id !== p.id && !x.eliminated).map(x => (
                        <button key={x.id} className="btn btn-block" onClick={() => dispatch({ type: 'pickPlayer', playerId: x.id })}>{x.name}</button>
                    ))}
                </div>
            </Modal>
        );
    }
    if (pend.kind === 'upgradePick') {
        const choices: { stateId: number; slot: 'rent' | 'special'; label: string }[] = [];
        for (const [sidStr, b] of Object.entries(p.buildings)) {
            const sid = Number(sidStr);
            if (b.rent && b.rent.level < 3) choices.push({ stateId: sid, slot: 'rent', label: `${STATES[sid].name}: ${b.rent.type} L${b.rent.level} -> L${b.rent.level + 1}` });
            if (b.special && b.special.level < 3) choices.push({ stateId: sid, slot: 'special', label: `${STATES[sid].name}: ${b.special.type} L${b.special.level} -> L${b.special.level + 1}` });
        }
        return (
            <Modal>
                <h2>Builder's Gift</h2>
                <p className="muted">Upgrade one building by 1 level, free.</p>
                <div className="btn-col">
                    {choices.map(c => (
                        <button key={c.stateId + c.slot} className="btn btn-block"
                            onClick={() => dispatch({ type: 'upgradePick', stateId: c.stateId, slot: c.slot })}>{c.label}</button>
                    ))}
                </div>
            </Modal>
        );
    }
    if (pend.kind === 'freeHouse') {
        const eligible = p.states.filter(id => !p.buildings[id]?.rent);
        return (
            <Modal>
                <h2>Free House</h2>
                <p className="muted">Build a free house on one of your full-country states.</p>
                <div className="btn-col">
                    {eligible.map(id => (
                        <button key={id} className="btn btn-block" onClick={() => dispatch({ type: 'freeHouse', stateId: id })}>
                            {STATES[id].name} ({STATES[id].country})
                        </button>
                    ))}
                </div>
            </Modal>
        );
    }
    return null;
}

export function TeleportModal({ s, dispatch }: { s: GameState; dispatch: (a: Action) => void }) {
    const pend = s.pending;
    if (pend?.kind !== 'teleportPick') return null;
    const states = STATES.filter(st => pend.mode === 'beach' ? st.ring === 'Outer' : true);
    return (
        <Modal wide>
            <h2>{pend.mode === 'beach' ? 'Beach Teleport' : 'Free Flight'}</h2>
            <p className="muted">{pend.mode === 'beach' ? 'Move to any Outer ring state. No rent if it is owned.' : 'Fly to any state, free. Landing resolves normally.'}</p>
            <div className="state-grid">
                {states.map(st => (
                    <button key={st.id} className="btn btn-sm" onClick={() => dispatch({ type: 'teleport', stateId: st.id })}>
                        {st.name}{s.stateOwners[st.id] === null ? '' : ' *'}
                    </button>
                ))}
            </div>
        </Modal>
    );
}

export function TradeOfferModal({ s, dispatch }: { s: GameState; dispatch: (a: Action) => void }) {
    const pend = s.pending;
    if (pend?.kind !== 'tradeOffer') return null;
    const from = s.players[pend.from];
    const o = pend.offer;
    const list = (states: number[], stocks: Record<string, number>, cash: number) => [
        cash > 0 ? `${fmt(cash)} cash` : null,
        ...states.map(id => STATES[id].name),
        ...Object.entries(stocks).map(([sym, q]) => `${q}x ${sym}`),
    ].filter(Boolean).join(', ') || 'nothing';
    return (
        <Modal>
            <h2>Trade offer</h2>
            <p>{from.name} offers: <b>{list(o.giveStates, o.giveStocks, o.giveCash)}</b></p>
            <p>and asks for: <b>{list(o.wantStates, o.wantStocks, o.wantCash)}</b></p>
            <p className="muted">Pass the device - this decision belongs to {s.players[s.currentPlayer].name}.</p>
            <div className="btn-row">
                <button className="btn btn-primary" onClick={() => dispatch({ type: 'tradeAnswer', accept: true })}>Accept</button>
                <button className="btn" onClick={() => dispatch({ type: 'tradeAnswer', accept: false })}>Decline</button>
            </div>
        </Modal>
    );
}
