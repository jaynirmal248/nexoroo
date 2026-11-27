// Game creation, turn flow, tile resolution, and the act() dispatcher.
import type { Action, GameState, GameSettings, Player, Tile } from './types';
import {
    TILES, STATES, FORYN, ZEPHYR, STOCKS, STARTING_CASH, HEALTH_START, TAX_RATE, TAX_MAX,
    COURT_CASES, PLAYER_COLORS,
} from './data';
import { cur, log, netWorth, pick, rng, rollDie, shuffle } from './util';
import { charge, checkWin, eliminate, rentFor, settleDay, startingJob, fmtN } from './economy';
import { applyForyn, applyZephyr } from './cards';
import { actBank, actUniversity, actStock, actHospital, actCasino, actAirport, actCourt, actJail } from './actions';
import { actBuild, actTrade, actTradeAnswer, actMisc } from './actions2';

export interface NewPlayerSpec { name: string; isAI: boolean; aiLevel?: 'easy' | 'medium' | 'hard'; isGuest?: boolean }

export function createGame(settings: GameSettings, specs: NewPlayerSpec[], seed?: number): GameState {
    const s: GameState = {
        version: 1,
        gameId: 'g' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36),
        createdAt: Date.now(),
        settings,
        players: specs.map((sp, i) => ({
            id: i, name: sp.name, isAI: sp.isAI, aiLevel: sp.aiLevel, color: PLAYER_COLORS[i],
            position: 0, laps: 0, cash: settings.startingCash, bank: 0, loan: 0, loanMissedDays: 0,
            job: null, daysOnJob: 0, degrees: [], health: HEALTH_START,
            states: [], buildings: {}, stocks: {}, insurance: 'none', heldCards: [],
            rentContractLeft: 0, bankBonusNext: false, holidayPassNext: false,
            missedTurns: 0, missReason: '', inJail: false, jailTurnsLeft: 0,
            pendingCase: null, pendingLayoff: false, severancePending: 0,
            totalEarned: 0, peakNetWorth: settings.startingCash, eliminated: false,
            isGuest: !!sp.isGuest,
        })),
        currentPlayer: 0, turnNumber: 1, day: 1,
        stateOwners: STATES.map(() => null),
        dice: null, lastRollWasDouble6: false,
        forynDeck: [], zephyrDeck: [],
        stocks: {}, worldEffects: [], hospitalBuilt: false,
        phase: 'awaitRoll', pending: null, log: [], winner: null,
        rngSeed: seed ?? Math.floor(Math.random() * 2 ** 31), rngCalls: 0, lastAutosave: Date.now(),
    };
    s.forynDeck = shuffle(s, FORYN.map((_, i) => i));
    s.zephyrDeck = shuffle(s, ZEPHYR.map((_, i) => i));
    for (const def of STOCKS) s.stocks[def.symbol] = { price: def.base, history: [def.base] };
    for (const p of s.players) {
        p.job = startingJob(s);
        log(s, `${p.name} starts work as a ${p.job.name}.`, 'info');
    }
    log(s, `New game: ${settings.mode === 'classic' ? `Classic, target ${fmtN(settings.target)}` : 'Continuous'} - ${specs.map(x => x.name).join(' vs ')}.`, 'info');
    beginTurn(s);
    return s;
}

export function cloneState(s: GameState): GameState {
    return JSON.parse(JSON.stringify(s));
}

// ---- turn flow ----

export function beginTurn(s: GameState) {
    const p = cur(s);
    s.dice = null;
    s.lastRollWasDouble6 = false;
    if (p.eliminated) { advancePlayer(s); return; }
    if (p.pendingLayoff) {
        s.pending = { kind: 'pickJob' };
        s.phase = 'resolving';
        return;
    }
    if (p.inJail) {
        if (p.jailTurnsLeft <= 0) {
            p.inJail = false;
            log(s, `${p.name} has served the jail time and is free.`, 'good');
        } else {
            s.pending = { kind: 'jail' };
            s.phase = 'resolving';
            return;
        }
    }
    if (p.missedTurns > 0) {
        p.missedTurns--;
        log(s, `${p.name} misses this turn (${p.missReason || 'unavailable'}${p.missedTurns > 0 ? `, ${p.missedTurns} left` : ''}).`, 'bad');
        s.phase = 'awaitEndTurn';
        s.pending = null;
        return;
    }
    s.phase = 'awaitRoll';
    s.pending = null;
}

export function advancePlayer(s: GameState) {
    const n = s.players.length;
    let next = s.currentPlayer;
    for (let i = 0; i < n; i++) {
        next = (next + 1) % n;
        if (!s.players[next].eliminated) break;
    }
    s.currentPlayer = next;
    s.turnNumber++;
    beginTurn(s);
}

function doRoll(s: GameState) {
    const p = cur(s);
    const d1 = rollDie(s), d2 = rollDie(s);
    s.dice = [d1, d2];
    const double6 = d1 === 6 && d2 === 6;
    s.lastRollWasDouble6 = double6;
    log(s, `${p.name} rolls ${d1} + ${d2}${double6 ? ' - DOUBLE SIX, extra turn after this one!' : ''}.`, 'info');
    moveBy(s, d1 + d2);
}

function moveBy(s: GameState, steps: number) {
    const p = cur(s);
    const old = p.position;
    let np = old + steps;
    let passedStart = false;
    if (np >= TILES.length) { np -= TILES.length; passedStart = true; }
    p.position = np;
    if (passedStart || np === 0) {
        log(s, `${p.name} passes Start - a new day begins.`, 'info');
        settleDay(s, p);
        if (s.phase === 'gameOver') return;
    }
    resolveTile(s);
}

export function resolveTile(s: GameState) {
    const p = cur(s);
    const t: Tile = TILES[p.position];
    switch (t.kind) {
        case 'start':
            s.phase = 'awaitEndTurn';
            break;
        case 'state': {
            const sid = t.stateId!;
            const owner = s.stateOwners[sid];
            if (owner === null) {
                s.pending = { kind: 'buyState', stateId: sid };
                s.phase = 'resolving';
            } else if (owner === p.id) {
                s.pending = { kind: 'build', stateId: sid };
                s.phase = 'resolving';
            } else {
                const rent = rentFor(s, sid, p);
                const o = s.players[owner];
                if (rent > 0) {
                    const paid = charge(s, p, rent, `rent at ${STATES[sid].name}`, true);
                    o.cash += paid;
                    o.totalEarned += paid;
                    log(s, `${p.name} pays ${fmtN(paid)} rent to ${o.name} (${STATES[sid].name}).`, 'money');
                } else {
                    log(s, `${p.name} stays at ${STATES[sid].name} - rent freeze, nothing paid.`, 'info');
                }
                if (s.phase !== 'gameOver') s.phase = 'awaitEndTurn';
            }
            break;
        }
        case 'foryn':
            s.pending = { kind: 'draw', deck: 'foryn' };
            s.phase = 'resolving';
            break;
        case 'zephyr':
            s.pending = { kind: 'draw', deck: 'zephyr' };
            s.phase = 'resolving';
            break;
        case 'bank': s.pending = { kind: 'bank' }; s.phase = 'resolving'; break;
        case 'tax': {
            const tax = Math.min(TAX_MAX, Math.round(p.cash * TAX_RATE));
            charge(s, p, tax, 'income tax', true);
            log(s, `${p.name} pays ${fmtN(tax)} tax at the Tax Office.`, 'money');
            s.phase = s.phase === 'gameOver' ? 'gameOver' : 'awaitEndTurn';
            break;
        }
        case 'university': s.pending = { kind: 'university' }; s.phase = 'resolving'; break;
        case 'casino': s.pending = { kind: 'casino' }; s.phase = 'resolving'; break;
        case 'airport': s.pending = { kind: 'airport' }; s.phase = 'resolving'; break;
        case 'stock': s.pending = { kind: 'stock' }; s.phase = 'resolving'; break;
        case 'court': {
            if (!p.pendingCase && rng(s) < 0.4) {
                const c = pick(s, COURT_CASES);
                p.pendingCase = { label: c.label, fine: c.fine, source: 'Court' };
                log(s, `${p.name} is called into Court on a ${c.label} case (fine ${fmtN(c.fine)}).`, 'bad');
            }
            if (p.pendingCase) { s.pending = { kind: 'court' }; s.phase = 'resolving'; }
            else { log(s, `${p.name} stops by the Court - a quiet day, no cases.`, 'info'); s.phase = 'awaitEndTurn'; }
            break;
        }
        case 'cityhospital':
            s.pending = { kind: 'hospital', stateId: null };
            s.phase = 'resolving';
            break;
    }
}

function doDraw(s: GameState) {
    const pending = s.pending;
    if (pending?.kind !== 'draw') return;
    const deckName = pending.deck;
    const deck = deckName === 'foryn' ? s.forynDeck : s.zephyrDeck;
    if (deck.length === 0) {
        const full = deckName === 'foryn' ? FORYN : ZEPHYR;
        const fresh = shuffle(s, full.map((_, i) => i));
        deck.push(...fresh);
    }
    const idx = deck.pop()!;
    const res = deckName === 'foryn' ? applyForyn(s, idx) : applyZephyr(s, idx);
    log(s, `${cur(s).name} draws ${deckName === 'foryn' ? 'Foryn' : 'Zephyr'}: ${deckName === 'foryn' ? FORYN[idx].name : ZEPHYR[idx].name}.`, 'card');
    // a follow-up pending set by the card (court, picks, teleports) replaces the result display
    if (s.pending && s.pending.kind !== 'draw') return;
    s.pending = { kind: 'result', title: res.title, lines: res.lines, deck: deckName, cardIndex: idx };
    s.phase = 'resolving';
}

function doBuy(s: GameState, yes: boolean) {
    const pending = s.pending;
    if (pending?.kind !== 'buyState') return;
    const p = cur(s);
    const st = STATES[pending.stateId];
    if (yes) {
        let price = st.price;
        if (pending.discountPct) price = Math.round(price * (1 - pending.discountPct / 100));
        if (p.heldCards.includes('Bulk Discount')) {
            price = Math.round(price * 0.75);
            p.heldCards = p.heldCards.filter(c => c !== 'Bulk Discount');
            log(s, 'Bulk Discount takes 25% off.', 'card');
        }
        if (p.cash + p.bank < price) {
            log(s, `${p.name} cannot afford ${st.name}.`, 'bad');
        } else {
            charge(s, p, price, `buying ${st.name}`, true);
            s.stateOwners[st.id] = p.id;
            p.states.push(st.id);
            log(s, `${p.name} buys ${st.name} (${st.country}) for ${fmtN(price)}.`, 'good');
            const countryStates = STATES.filter(x => x.country === st.country);
            if (countryStates.every(x => s.stateOwners[x.id] === p.id)) {
                log(s, `${p.name} now owns ALL of ${st.country} - rents doubled, building unlocked!`, 'good');
            }
        }
    } else {
        log(s, `${p.name} passes on ${st.name}.`, 'info');
    }
    s.pending = null;
    s.phase = 'awaitEndTurn';
    checkWin(s);
}

// Continue from result/none pendings.
function doContinue(s: GameState) {
    if (s.pending && (s.pending.kind === 'result' || s.pending.kind === 'none')) {
        s.pending = null;
        s.phase = 'awaitEndTurn';
    }
}

function doEndTurn(s: GameState) {
    if (s.phase !== 'awaitEndTurn') return;
    if (s.lastRollWasDouble6 && !cur(s).eliminated && !cur(s).inJail && cur(s).missedTurns === 0) {
        s.lastRollWasDouble6 = false;
        s.dice = null;
        s.phase = 'awaitRoll';
        log(s, `${cur(s).name} takes the extra turn.`, 'info');
        return;
    }
    s.pending = null;
    advancePlayer(s);
}

// Travel to a hospital: costs the whole turn, heals to 100, stay on the same tile.
function doHospitalTravel(s: GameState) {
    const p = cur(s);
    if (s.phase !== 'awaitRoll') return;
    if (!s.hospitalBuilt) { log(s, 'No hospital exists yet - nowhere to get treated.', 'bad'); return; }
    if (p.health >= 100) { log(s, `${p.name} is already at full health.`, 'info'); return; }
    let cost = 2000;
    if (p.insurance === 'health' || p.insurance === 'total') cost = Math.round(cost * 0.3);
    charge(s, p, cost, 'hospital trip');
    p.health = 100;
    log(s, `${p.name} spends the turn travelling to a hospital and heals to 100 (-${fmtN(cost)}).`, 'good');
    s.phase = 'awaitEndTurn';
}

export function act(state: GameState, action: Action): GameState {
    const s = cloneState(state);
    if (s.phase === 'gameOver') return s;
    switch (action.type) {
        case 'roll': if (s.phase === 'awaitRoll') doRoll(s); break;
        case 'endTurn': doEndTurn(s); break;
        case 'draw': doDraw(s); break;
        case 'continue': doContinue(s); break;
        case 'buy': doBuy(s, action.yes); break;
        case 'hospitalTravel': doHospitalTravel(s); break;
        case 'casinoBet': case 'casinoSkip': actCasino(s, action); break;
        case 'fly': case 'flySkip': actAirport(s, action); break;
        case 'court': actCourt(s, action.choice); break;
        case 'jail': actJail(s, action.choice); break;
        case 'bank': case 'insurance': case 'bankDone': actBank(s, action); break;
        case 'degree': case 'degreeSkip': actUniversity(s, action); break;
        case 'stock': case 'stockDone': actStock(s, action); break;
        case 'hospital': actHospital(s, action.treatment); break;
        case 'build': case 'setFee': actBuild(s, action); break;
        case 'trade': actTrade(s, action.to, action.offer); break;
        case 'tradeAnswer': actTradeAnswer(s, action.accept); break;
        case 'pickJob': case 'pickPlayer': case 'upgradePick': case 'freeHouse': case 'teleport':
            actMisc(s, action); break;
    }
    return s;
}
