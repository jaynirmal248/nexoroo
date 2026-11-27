// Tap any tile to inspect it. Shows the full state card (price, rent, owner, buildings) or what a special tile does.
import React from 'react';
import type { GameState } from '../engine/types';
import { STATES, TILES, TAX_RATE, TAX_MAX, fmt } from '../engine/data';
import { COUNTRY_COLOR, KIND_LABEL, ownerOfTile } from './boards/common';

const SPECIAL_INFO: Record<string, string> = {
    start: 'Passing Start begins a new day: salary, bank interest, living cost, loan interest and building income all settle.',
    foryn: 'Draw a Foryn card - personal luck: jackpots, fines, gifts and surprises for you alone.',
    zephyr: 'Draw a Zephyr card - a world event that hits every player at once.',
    bank: 'Deposit and withdraw (1%/day interest), take or repay loans (3%/day), and buy insurance.',
    tax: `Pay income tax: ${Math.round(TAX_RATE * 100)}% of your cash, capped at ${fmt(TAX_MAX)}.`,
    university: 'Study for degrees. Better degrees unlock better-paying jobs. Studying costs turns.',
    casino: 'Bet cash and roll: 1-3 lose, 4 gets it back, 5 pays 1.5x, 6 pays 2.5x.',
    airport: 'Fly to another ring for a fee. Pilots fly free.',
    stock: 'Buy and sell shares. Prices move every day - buy low, sell high.',
    court: 'Settle court cases: pay the fine, fight it with a lawyer, or refuse and risk jail.',
    cityhospital: 'Get treated: checkup, full treatment or surgery. Health matters once hospitals exist.',
};

export function TileInfo({ s, tileId, onClose }: { s: GameState; tileId: number; onClose: () => void }) {
    const t = TILES[tileId];
    if (!t) return null;
    const st = t.kind === 'state' ? STATES[t.stateId!] : null;
    const owner = st ? ownerOfTile(s, st.id) : null;
    const b = st && owner ? owner.buildings[st.id] : undefined;
    const countryStates = st ? STATES.filter(x => x.country === st.country) : [];
    const ownedInCountry = st && owner ? countryStates.filter(x => s.stateOwners[x.id] === owner.id).length : 0;
    const fullSet = st && owner && ownedInCountry === countryStates.length;
    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="tileinfo" onClick={e => e.stopPropagation()}>
                {st ? (
                    <>
                        <div className="tileinfo-band" style={{ background: COUNTRY_COLOR[st.country] }}>
                            <span>{st.country}</span>
                            <span>{st.ring} ring</span>
                        </div>
                        <div className="tileinfo-deed">TITLE DEED</div>
                        <div className="tileinfo-body">
                            <div className="tileinfo-name">{st.name}</div>
                            <div className="tileinfo-row"><span>Price</span><b>{fmt(st.price)}</b></div>
                            <div className="tileinfo-row"><span>Rent</span><b>{fmt(st.rent)}{fullSet ? ' x2 (full country)' : ''}</b></div>
                            <div className="tileinfo-row"><span>Owner</span>
                                <b>{owner ? <><span className="tileinfo-dot" style={{ background: owner.color }} /> {owner.name}</> : 'Unowned'}</b>
                            </div>
                            {owner && (
                                <div className="tileinfo-row"><span>{st.country}</span><b>{ownedInCountry}/{countryStates.length} owned</b></div>
                            )}
                            {b?.rent && (
                                <div className="tileinfo-row"><span>Building</span>
                                    <b>{b.rent.type === 'house' ? `House L${b.rent.level}` : `Hotel L${b.rent.level}`}</b>
                                </div>
                            )}
                            {b?.special && (
                                <div className="tileinfo-row"><span>Special</span>
                                    <b>{b.special.type === 'factory' ? `Factory L${b.special.level}` : b.special.type === 'hospital' ? `Hospital L${b.special.level}` : `Stadium L${b.special.level}`}</b>
                                </div>
                            )}
                            {!owner && <div className="tileinfo-hint">Land here to buy it. Own the whole country to double rent and unlock building.</div>}
                        </div>
                    </>
                ) : (
                    <>
                        <div className="tileinfo-band tileinfo-band-special"><span>{KIND_LABEL[t.kind]}</span></div>
                        <div className="tileinfo-body">
                            <div className="tileinfo-name">{t.label}</div>
                            <p className="tileinfo-desc">{SPECIAL_INFO[t.kind]}</p>
                        </div>
                    </>
                )}
                <button className="btn btn-primary tileinfo-close" onClick={onClose}>Close</button>
            </div>
        </div>
    );
}
