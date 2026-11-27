// All decision modals, driven by state.pending. Part 1: dispatcher + draw/result/buy/court/casino/airport/jail.
import React from 'react';
import type { Action, GameState } from '../engine/types';
import { FORYN, ZEPHYR, STATES, AIRPORT_FEES, CASINO_MIN_BET, CASINO_MAX_BET, TILES, fmt } from '../engine/data';
import { bailOf } from '../engine/actions';
import { hasEffect } from '../engine/util';
import { BankModal, UniversityModal, StockModal, HospitalModal, BuildModal, PickModals, TeleportModal, TradeOfferModal } from './Modals2';
import { CardPopup } from './fx';

export function Modal({ children, wide, watch }: { children: React.ReactNode; wide?: boolean; watch?: boolean }) {
    return (
        <div className="modal-overlay">
            <div className={`modal${wide ? ' modal-wide' : ''}${watch ? ' modal-watch' : ''}`}>
                {watch && <div className="modal-watch-tag">Computer is deciding...</div>}
                {children}
            </div>
        </div>
    );
}

export function PendingModal({ s, dispatch }: { s: GameState; dispatch: (a: Action) => void }) {
    const pend = s.pending;
    if (!pend || s.phase === 'gameOver') return null;
    const p = s.players[s.currentPlayer];
    // Card draws are big visible events for everyone, human or computer.
    if (pend.kind === 'result' && pend.deck && pend.cardIndex !== undefined) {
        return <CardPopup pend={pend} watch={p.isAI} onContinue={() => dispatch({ type: 'continue' })} />;
    }
    // During AI turns the modal is read-only: no human clicks inside computer decisions.
    if (p.isAI && pend.kind !== 'tradeOffer') {
        return (
            <Modal watch>
                <AiPeek s={s} />
            </Modal>
        );
    }
    switch (pend.kind) {
        case 'draw': {
            const deck = pend.deck === 'foryn' ? s.forynDeck : s.zephyrDeck;
            return (
                <Modal>
                    <h2>{pend.deck === 'foryn' ? 'Foryn card' : 'Zephyr world event'}</h2>
                    <p className="muted">{pend.deck === 'foryn' ? 'Personal - only affects you.' : 'Hits the whole world.'} {deck.length} cards left.</p>
                    <button className="btn btn-primary" onClick={() => dispatch({ type: 'draw' })}>Draw</button>
                </Modal>
            );
        }
        case 'result': {
            const card = pend.deck && pend.cardIndex !== undefined
                ? (pend.deck === 'foryn' ? FORYN[pend.cardIndex] : ZEPHYR[pend.cardIndex]) : null;
            return (
                <Modal>
                    <h2>{pend.title}</h2>
                    {card && <p className="card-text"><span className="card-tag">{card.tag}</span> {card.effect}</p>}
                    <ul className="result-lines">{pend.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
                    <button className="btn btn-primary" onClick={() => dispatch({ type: 'continue' })}>Continue</button>
                </Modal>
            );
        }
        case 'none':
            return (
                <Modal>
                    <ul className="result-lines">{pend.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
                    <button className="btn btn-primary" onClick={() => dispatch({ type: 'continue' })}>Continue</button>
                </Modal>
            );
        case 'buyState': {
            const st = STATES[pend.stateId];
            let price = st.price;
            if (pend.discountPct) price = Math.round(price * (1 - pend.discountPct / 100));
            if (p.heldCards.includes('Bulk Discount')) price = Math.round(price * 0.75);
            return (
                <Modal>
                    <h2>{st.name}</h2>
                    <p className="muted">{st.country} - {st.ring} ring. Rent {fmt(st.rent)}{pend.discountPct ? ` - card discount ${pend.discountPct}%` : ''}</p>
                    <p className="price-line">{fmt(price)}</p>
                    <p className="muted">You hold {fmt(p.cash)} cash + {fmt(p.bank)} bank.</p>
                    <div className="btn-row">
                        <button className="btn btn-primary" disabled={p.cash + p.bank < price} onClick={() => dispatch({ type: 'buy', yes: true })}>Buy</button>
                        <button className="btn" onClick={() => dispatch({ type: 'buy', yes: false })}>Pass</button>
                    </div>
                </Modal>
            );
        }
        case 'court': {
            const c = p.pendingCase;
            if (!c) return null;
            const isLawyer = p.job?.name === 'Lawyer';
            return (
                <Modal>
                    <h2>Court: {c.label}</h2>
                    <p className="muted">Fine {fmt(c.fine)}. Pay it, or fight: {isLawyer ? 'you are a Lawyer - free defense, win on 2-6' : 'lawyer costs 1,000, win on 4-6'}.</p>
                    <p className="muted">Win: fine cancelled + 500 compensation. Lose: double fine + miss a turn. Roll a 1 or refuse: jail ({fmt(bailOf(c.fine))} bail).</p>
                    <div className="btn-row">
                        <button className="btn btn-primary" onClick={() => dispatch({ type: 'court', choice: 'pay' })}>Pay {fmt(c.fine)}</button>
                        <button className="btn" onClick={() => dispatch({ type: 'court', choice: 'fight' })}>Fight it{!isLawyer && ' (1,000)'}</button>
                        <button className="btn btn-danger" onClick={() => dispatch({ type: 'court', choice: 'refuse' })}>Refuse</button>
                    </div>
                </Modal>
            );
        }
        case 'casino': return <CasinoModal s={s} dispatch={dispatch} />;
        case 'airport': return <AirportModal s={s} dispatch={dispatch} />;
        case 'jail':
            return (
                <Modal>
                    <h2>In jail</h2>
                    <p className="muted">{p.jailTurnsLeft} turn{p.jailTurnsLeft === 1 ? '' : 's'} left. Bail out for {fmt(bailOf(1500))} and play this turn.</p>
                    <div className="btn-row">
                        <button className="btn btn-primary" onClick={() => dispatch({ type: 'jail', choice: 'bail' })}>Pay bail {fmt(bailOf(1500))}</button>
                        <button className="btn" onClick={() => dispatch({ type: 'jail', choice: 'serve' })}>Serve the turn</button>
                    </div>
                </Modal>
            );
        case 'bank': return <BankModal s={s} dispatch={dispatch} />;
        case 'university': return <UniversityModal s={s} dispatch={dispatch} />;
        case 'stock': return <StockModal s={s} dispatch={dispatch} />;
        case 'hospital': return <HospitalModal s={s} dispatch={dispatch} />;
        case 'build': return <BuildModal s={s} dispatch={dispatch} />;
        case 'pickJob': case 'pickPlayer': case 'upgradePick': case 'freeHouse':
            return <PickModals s={s} dispatch={dispatch} />;
        case 'teleportPick': return <TeleportModal s={s} dispatch={dispatch} />;
        case 'tradeOffer': return <TradeOfferModal s={s} dispatch={dispatch} />;
    }
}

// Compact read-only view of what the AI is deciding about.
function AiPeek({ s }: { s: GameState }) {
    const pend = s.pending;
    if (!pend) return null;
    const p = s.players[s.currentPlayer];
    let body: React.ReactNode = pend.kind;
    if (pend.kind === 'buyState') {
        const st = STATES[pend.stateId];
        body = <>{p.name} is looking at <b>{st.name}</b> ({fmt(st.price)})</>;
    } else if (pend.kind === 'draw') {
        body = <>{p.name} draws a {pend.deck === 'foryn' ? 'Foryn' : 'Zephyr'} card</>;
    } else if (pend.kind === 'result') {
        body = <><b>{pend.title}</b><ul className="result-lines">{pend.lines.map((l, i) => <li key={i}>{l}</li>)}</ul></>;
    } else if (pend.kind === 'court') {
        body = <>{p.name} is in court{p.pendingCase ? `: ${p.pendingCase.label} (${fmt(p.pendingCase.fine)})` : ''}</>;
    } else if (pend.kind === 'jail') {
        body = <>{p.name} is in jail ({p.jailTurnsLeft} left)</>;
    }
    return <div className="ai-peek">{body}</div>;
}

function CasinoModal({ s, dispatch }: { s: GameState; dispatch: (a: Action) => void }) {
    const p = s.players[s.currentPlayer];
    const [bet, setBet] = React.useState(1000);
    return (
        <Modal>
            <h2>Casino</h2>
            <p className="muted">Roll 1-3: lose it. 4: bet back. 5: 1.5x back. 6: 2.5x back. Cash only.</p>
            <input type="range" min={CASINO_MIN_BET} max={Math.min(CASINO_MAX_BET, Math.max(CASINO_MIN_BET, p.cash))} step={100}
                value={bet} onChange={e => setBet(Number(e.target.value))} />
            <p className="price-line">Bet {fmt(bet)}</p>
            <div className="btn-row">
                <button className="btn btn-primary" disabled={bet > p.cash} onClick={() => dispatch({ type: 'casinoBet', amount: bet })}>Roll</button>
                <button className="btn" onClick={() => dispatch({ type: 'casinoSkip' })}>Walk away</button>
            </div>
        </Modal>
    );
}

function AirportModal({ s, dispatch }: { s: GameState; dispatch: (a: Action) => void }) {
    const p = s.players[s.currentPlayer];
    const myRing = TILES[p.position].ring as 'Outer' | 'Middle' | 'Center';
    const others = (['Outer', 'Middle', 'Center'] as const).filter(r => r !== myRing);
    const feeFor = (r: 'Outer' | 'Middle' | 'Center') => {
        let f = AIRPORT_FEES[r];
        if (hasEffect(s, 'Fuel Crisis')) f *= 2;
        if (hasEffect(s, 'Tourism Wave') || p.job?.name === 'Pilot' || p.heldCards.includes('Upgraded Seat')) f = 0;
        return f;
    };
    return (
        <Modal>
            <h2>Airport</h2>
            <p className="muted">A flight takes the rest of your turn. {p.job?.name === 'Pilot' && 'Pilots fly free.'}</p>
            <div className="btn-col">
                {others.map(r => (
                    <button key={r} className="btn" onClick={() => dispatch({ type: 'fly', destRing: r })}>
                        Fly to {r} ring - {feeFor(r) === 0 ? 'FREE' : fmt(feeFor(r))}
                    </button>
                ))}
                <button className="btn" onClick={() => dispatch({ type: 'flySkip' })}>Stay</button>
            </div>
        </Modal>
    );
}
