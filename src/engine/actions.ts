// Tile + decision handlers: bank, university, stocks, hospital, building, casino, airport, court, jail, trades.
import type { Action, GameState, InsuranceKind, Ring, TradePayload } from './types';
import {
    TILES, STATES, BUILDINGS, DEGREES, AIRPORT_FEES, LAWYER_FEE, COURT_WIN_COMPENSATION, BAIL_MIN,
    JAIL_TURNS, CASINO_MIN_BET, CASINO_MAX_BET, INSURANCE, CHECKUP_COST, CHECKUP_HEAL, TREATMENT_COST,
    SURGERY_COST, HOSPITAL_HEAL_CAP, LOAN_MAX_NETWORTH_FRAC, LOAN_MIN,
} from './data';
import { cur, hasEffect, hasInsurance, log, netWorth, netWorthWithStocks, ownsFullCountry, rollDie } from './util';
import { charge, checkWin, earn, fmtN } from './economy';
import { resolveTile } from './game';

const done = (s: GameState) => { s.pending = null; s.phase = 'awaitEndTurn'; checkWin(s); };

// ---------- Casino ----------
export function actCasino(s: GameState, a: { type: 'casinoBet'; amount: number } | { type: 'casinoSkip' }) {
    if (s.pending?.kind !== 'casino') return;
    const p = cur(s);
    if (a.type === 'casinoSkip') { log(s, `${p.name} walks past the tables.`, 'info'); done(s); return; }
    const bet = Math.max(CASINO_MIN_BET, Math.min(CASINO_MAX_BET, Math.round(a.amount)));
    if (bet > p.cash) { log(s, `${p.name} doesn't hold ${fmtN(bet)} cash for that bet.`, 'bad'); return; }
    const d = rollDie(s);
    p.cash -= bet;
    let line: string;
    if (d <= 3) line = `Rolled ${d} - the house wins. -${fmtN(bet)}.`;
    else if (d === 4) { p.cash += bet; line = `Rolled ${d} - bet returned.`; }
    else if (d === 5) { const w = Math.round(bet * 1.5); p.cash += w; p.totalEarned += w - bet; line = `Rolled ${d} - win! +${fmtN(w)} back.`; }
    else { const w = Math.round(bet * 2.5); p.cash += w; p.totalEarned += w - bet; line = `Rolled ${d} - JACKPOT! +${fmtN(w)} back.`; }
    log(s, `Casino: ${p.name} bets ${fmtN(bet)}. ${line}`, 'card');
    s.pending = { kind: 'result', title: 'Casino', lines: [line] };
}

// ---------- Airport ----------
export function actAirport(s: GameState, a: { type: 'fly'; destRing: Ring } | { type: 'flySkip' }) {
    if (s.pending?.kind !== 'airport') return;
    const p = cur(s);
    if (a.type === 'flySkip') { done(s); return; }
    const here = TILES[p.position].ring;
    if (a.destRing === here) { log(s, 'You are already in that ring.', 'info'); return; }
    let fee = AIRPORT_FEES[a.destRing];
    if (hasEffect(s, 'Fuel Crisis')) fee *= 2;
    if (hasEffect(s, 'Tourism Wave')) fee = 0;
    if (p.job?.name === 'Pilot') fee = 0;
    if (p.heldCards.includes('Upgraded Seat')) {
        fee = 0;
        p.heldCards = p.heldCards.filter(c => c !== 'Upgraded Seat');
        log(s, 'Upgraded Seat covers the flight.', 'card');
    }
    charge(s, p, fee, `flight to the ${a.destRing} ring`);
    const dest = TILES.find(t => t.kind === 'airport' && t.ring === a.destRing)!;
    p.position = dest.id;
    log(s, `${p.name} flies to the ${a.destRing} ring airport${fee > 0 ? ` (-${fmtN(fee)})` : ' for free'}. The flight takes the turn.`, 'info');
    done(s);
}

// ---------- Court ----------
export function actCourt(s: GameState, choice: 'pay' | 'fight' | 'refuse') {
    if (s.pending?.kind !== 'court') return;
    const p = cur(s);
    const c = p.pendingCase;
    if (!c) { done(s); return; }
    const isLawyer = p.job?.name === 'Lawyer';
    if (choice === 'pay') {
        charge(s, p, c.fine, `${c.label} fine`, true);
        log(s, `${p.name} pays the ${fmtN(c.fine)} fine for ${c.label}.`, 'money');
        p.pendingCase = null;
        done(s);
        return;
    }
    if (choice === 'refuse') {
        log(s, `${p.name} refuses to pay - sent to jail for ${JAIL_TURNS} turns. Bail: ${fmtN(bailOf(c.fine))}.`, 'bad');
        p.pendingCase = null;
        p.inJail = true;
        p.jailTurnsLeft = JAIL_TURNS;
        done(s);
        return;
    }
    // fight
    if (isLawyer) log(s, `${p.name} argues their own case (Lawyer - free, wins on 2+).`, 'info');
    else charge(s, p, LAWYER_FEE, 'lawyer fee');
    const d = rollDie(s);
    const wins = isLawyer ? d >= 2 : d >= 4;
    p.pendingCase = null;
    if (wins) {
        earn(s, p, COURT_WIN_COMPENSATION, 'case won');
        s.pending = { kind: 'result', title: `${c.label}: WON`, lines: [`Rolled ${d} - case dismissed. Fine cancelled, +${fmtN(COURT_WIN_COMPENSATION)} compensation.`] };
        log(s, `${p.name} fights the ${c.label} case and WINS (rolled ${d}).`, 'good');
    } else if (d === 1) {
        log(s, `${p.name} loses the ${c.label} case badly (rolled 1) - jail for ${JAIL_TURNS} turns.`, 'bad');
        p.inJail = true;
        p.jailTurnsLeft = JAIL_TURNS;
        s.pending = { kind: 'result', title: `${c.label}: LOST BADLY`, lines: [`Rolled 1 - the court sends you to jail for ${JAIL_TURNS} turns. Bail: ${fmtN(bailOf(c.fine))}.`] };
    } else {
        const doubleFine = c.fine * 2;
        charge(s, p, doubleFine, `${c.label} lost case`, true);
        p.missedTurns += 1; p.missReason = 'Court defeat';
        s.pending = { kind: 'result', title: `${c.label}: LOST`, lines: [`Rolled ${d} - double fine ${fmtN(doubleFine)} and 1 missed turn.`] };
        log(s, `${p.name} loses the ${c.label} case - double fine ${fmtN(doubleFine)} + 1 missed turn.`, 'bad');
    }
}
export const bailOf = (fine: number) => Math.max(BAIL_MIN, fine);

export function actJail(s: GameState, choice: 'bail' | 'serve') {
    if (s.pending?.kind !== 'jail') return;
    const p = cur(s);
    if (choice === 'bail') {
        const bail = bailOf(1500);
        charge(s, p, bail, 'bail', true);
        p.inJail = false; p.jailTurnsLeft = 0;
        log(s, `${p.name} pays bail (-${fmtN(bail)}) and walks free.`, 'good');
        s.pending = null;
        s.phase = 'awaitRoll';
        return;
    }
    p.jailTurnsLeft--;
    log(s, `${p.name} serves time in jail (${p.jailTurnsLeft} turn${p.jailTurnsLeft === 1 ? '' : 's'} left).`, 'bad');
    if (p.jailTurnsLeft <= 0) { p.inJail = false; log(s, `${p.name} will be released next turn.`, 'info'); }
    s.pending = null;
    s.phase = 'awaitEndTurn';
}

// ---------- Bank ----------
export function actBank(s: GameState, a: Action) {
    if (s.pending?.kind !== 'bank') return;
    const p = cur(s);
    if (a.type === 'bankDone') { done(s); return; }
    if (a.type === 'insurance') {
        const kind: InsuranceKind = a.kind;
        if (kind === 'none') { p.insurance = 'none'; log(s, `${p.name} cancels all insurance.`, 'info'); }
        else { p.insurance = kind; log(s, `${p.name} takes out ${INSURANCE[kind].name} (${fmtN(INSURANCE[kind].perDay)}/day).`, 'info'); }
        return; // stay in bank modal
    }
    if (a.type !== 'bank') return;
    const amt = Math.max(0, Math.round(a.amount));
    switch (a.op) {
        case 'deposit': {
            const v = Math.min(amt, p.cash);
            if (v <= 0) return;
            p.cash -= v; p.bank += v;
            log(s, `${p.name} deposits ${fmtN(v)}.`, 'money');
            break;
        }
        case 'withdraw': {
            const v = Math.min(amt, p.bank);
            if (v <= 0) return;
            p.bank -= v; p.cash += v;
            log(s, `${p.name} withdraws ${fmtN(v)}.`, 'money');
            break;
        }
        case 'loan': {
            const maxLoan = Math.floor(LOAN_MAX_NETWORTH_FRAC * Math.max(0, netWorth(p))) - p.loan;
            const v = Math.min(amt, maxLoan);
            if (v < LOAN_MIN) { log(s, `The bank refuses - max additional loan is ${fmtN(Math.max(0, maxLoan))}.`, 'bad'); return; }
            p.loan += v; p.cash += v;
            log(s, `${p.name} takes a loan of ${fmtN(v)} (total loan ${fmtN(p.loan)}).`, 'money');
            break;
        }
        case 'repay': {
            const v = Math.min(amt, p.loan, p.cash);
            if (v <= 0) return;
            p.cash -= v; p.loan -= v;
            log(s, `${p.name} repays ${fmtN(v)} of the loan (left ${fmtN(p.loan)}).`, 'money');
            break;
        }
    }
}

// ---------- University ----------
export function actUniversity(s: GameState, a: { type: 'degree'; name: string } | { type: 'degreeSkip' }) {
    if (s.pending?.kind !== 'university') return;
    const p = cur(s);
    if (a.type === 'degreeSkip') { done(s); return; }
    const d = DEGREES.find(x => x.name === a.name);
    if (!d) return;
    if (p.degrees.includes(d.name)) { log(s, `${p.name} already holds the ${d.name} degree.`, 'info'); return; }
    let price = d.price;
    if (hasEffect(s, 'Education Drive')) price = Math.round(price * 0.75);
    if (p.heldCards.includes('Scholarship')) {
        price = Math.round(price * 0.5);
        p.heldCards = p.heldCards.filter(c => c !== 'Scholarship');
        log(s, 'Scholarship halves the degree price.', 'card');
    }
    if (p.cash + p.bank < price) { log(s, `${p.name} cannot afford the ${d.name} degree (${fmtN(price)}).`, 'bad'); return; }
    charge(s, p, price, `${d.name} degree`);
    p.degrees.push(d.name);
    p.missedTurns += d.studyTurns;
    p.missReason = `Studying for ${d.name}`;
    log(s, `${p.name} enrolls for ${d.name} (-${fmtN(price)}). Studying takes ${d.studyTurns} turn${d.studyTurns > 1 ? 's' : ''}. Unlocks: ${d.jobs.map(j => j.name).join(', ')}.`, 'good');
    done(s);
}

// ---------- Stock exchange ----------
export function actStock(s: GameState, a: { type: 'stock'; op: 'buy' | 'sell'; symbol: string; qty: number } | { type: 'stockDone' }) {
    if (s.pending?.kind !== 'stock') return;
    const p = cur(s);
    if (a.type === 'stockDone') { done(s); return; }
    const st = s.stocks[a.symbol];
    if (!st) return;
    const qty = Math.max(1, Math.floor(a.qty));
    if (a.op === 'buy') {
        const cost = st.price * qty;
        if (cost > p.cash + p.bank) { log(s, `${p.name} cannot afford ${qty} ${a.symbol}.`, 'bad'); return; }
        charge(s, p, cost, `buying ${qty} ${a.symbol}`, true);
        p.stocks[a.symbol] = (p.stocks[a.symbol] ?? 0) + qty;
        log(s, `${p.name} buys ${qty} ${a.symbol} @ ${fmtN(st.price)}.`, 'money');
    } else {
        const have = p.stocks[a.symbol] ?? 0;
        const q = Math.min(qty, have);
        if (q <= 0) return;
        p.stocks[a.symbol] = have - q;
        earn(s, p, st.price * q, `selling ${q} ${a.symbol}`);
    }
    // stay in the stock modal for more trades
}

// ---------- Hospital ----------
export function actHospital(s: GameState, treatment: 'checkup' | 'full' | 'surgery' | 'leave') {
    if (s.pending?.kind !== 'hospital') return;
    const p = cur(s);
    const stateId = s.pending.stateId;
    if (treatment === 'leave') { log(s, `${p.name} walks away untreated.`, 'info'); done(s); return; }
    let base = treatment === 'checkup' ? CHECKUP_COST : treatment === 'full' ? TREATMENT_COST : SURGERY_COST;
    let healTo = 100;
    let owner: number | null = null;
    let feeMult = 1;
    if (stateId !== null) {
        owner = s.stateOwners[stateId];
        const b = owner !== null ? s.players[owner].buildings[stateId]?.special : undefined;
        if (b?.type === 'hospital') {
            healTo = HOSPITAL_HEAL_CAP[b.level - 1];
            feeMult = b.feeMult ?? 1;
        }
    }
    let cost = Math.round(base * feeMult);
    if (hasEffect(s, 'Epidemic')) cost *= 2;
    if (owner === p.id) cost = Math.round(cost / 2); // owner pays half price
    if (hasInsurance(p, 'health')) cost = Math.round(cost * 0.3);
    charge(s, p, cost, 'hospital treatment');
    if (owner !== null && owner !== p.id) {
        const o = s.players[owner];
        o.cash += cost; o.totalEarned += cost;
        log(s, `${o.name}'s hospital collects the ${fmtN(cost)} fee.`, 'money');
    }
    if (treatment === 'checkup') p.health = Math.min(healTo, p.health + CHECKUP_HEAL);
    else p.health = healTo;
    if (treatment === 'surgery') p.health = 100;
    log(s, `${p.name} is treated (health now ${p.health}). -${fmtN(cost)}.`, 'good');
    done(s);
}
