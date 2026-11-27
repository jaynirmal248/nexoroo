// Money movement: charge/credit with loan + seizure + bankruptcy fallback, day settlement.
import type { GameState, Player } from './types';
import {
    STATES, LIVING_COST, BANK_INTEREST, LOAN_INTEREST, LOAN_MIN, LOAN_SEIZE_FRAC,
    LOAN_MISSED_DAYS_LIMIT, INSURANCE, HEALTH_DRAIN, COLLAPSE_MISSED_TURNS, COLLAPSE_BILL,
    COLLAPSE_WAKE_HEALTH, BUILDINGS, PROMOTION_DAYS, ALL_JOBS, STARTER_JOBS, DEGREES, STOCKS,
} from './data';
import { cur, effect, hasEffect, hasInsurance, highestState, log, netWorth, netWorthWithStocks, rng } from './util';

export function earn(s: GameState, p: Player, amount: number, why: string) {
    const a = Math.round(amount);
    if (a <= 0) return;
    p.cash += a;
    p.totalEarned += a;
    p.peakNetWorth = Math.max(p.peakNetWorth, netWorthWithStocks(s, p));
    log(s, `${p.name} collects ${fmtN(a)} (${why}).`, 'money');
}
export const fmtN = (x: number) => Math.round(x).toLocaleString('en-US');

// Seize the highest-priced state to clear the loan (spec: bank seizes state, extra comes back as cash).
export function seizeState(s: GameState, p: Player): boolean {
    const id = highestState(p);
    if (id < 0) return false;
    const st = STATES[id];
    const b = p.buildings[id];
    const value = st.price + (b?.rent?.paid ?? 0) + (b?.special?.paid ?? 0);
    p.states = p.states.filter(x => x !== id);
    delete p.buildings[id];
    s.stateOwners[id] = null;
    const cleared = Math.min(value, p.loan);
    p.loan -= cleared;
    const extra = value - cleared;
    if (extra > 0) { p.cash += extra; }
    log(s, `The bank seizes ${p.name}'s ${st.name} (worth ${fmtN(value)}) against the loan${extra > 0 ? `, returning ${fmtN(extra)}` : ''}.`, 'bad');
    updateHospitalFlag(s);
    return true;
}

export function updateHospitalFlag(s: GameState) {
    s.hospitalBuilt = s.players.some(p => !p.eliminated && Object.values(p.buildings).some(b => b.special?.type === 'hospital'));
}

// Take money from a player: cash, then bank, then (forced) loan, then seizure, then elimination (classic).
// Returns amount actually paid.
export function charge(s: GameState, p: Player, amount: number, why: string, silent = false): number {
    let due = Math.round(amount);
    if (due <= 0) return 0;
    // 1. cash
    const fromCash = Math.min(p.cash, due);
    p.cash -= fromCash; due -= fromCash;
    // 2. bank
    if (due > 0 && p.bank > 0) {
        const fromBank = Math.min(p.bank, due);
        p.bank -= fromBank; due -= fromBank;
        if (fromBank > 0) log(s, `${p.name}'s bank covers ${fmtN(fromBank)} of the ${why}.`, 'info');
    }
    // 3. forced loan
    if (due > 0) {
        const bump = Math.max(LOAN_MIN, Math.ceil(due / 100) * 100);
        p.loan += bump;
        const use = Math.min(bump, due);
        due -= use;
        log(s, `${p.name} is short and takes a forced bank loan of ${fmtN(bump)} (${why}).`, 'bad');
    }
    // 4. loan too big -> seizure, repeatedly
    while (p.loan > LOAN_SEIZE_FRAC * Math.max(1, netWorth(p)) && p.states.length > 0) {
        seizeState(s, p);
        if (p.loan <= 0) break;
        // after seizure, try paying the remainder from the cash returned
        const pay = Math.min(p.cash, due);
        p.cash -= pay; due -= pay;
        if (due <= 0) break;
    }
    if (due > 0 && p.loan > LOAN_SEIZE_FRAC * Math.max(1, netWorth(p)) && p.states.length === 0) {
        if (s.settings.mode === 'classic') {
            eliminate(s, p, `could not pay ${why}`);
            due = 0;
        } else {
            // Continuous: the bank keeps lending; the player fights back.
            log(s, `${p.name} is deep in debt but stays in the game (Continuous mode).`, 'bad');
            p.cash += due; // bank covers it as extended credit
            p.loan += due;
            due = 0;
        }
    }
    const paid = amount - due;
    if (paid > 0 && !silent) log(s, `${p.name} pays ${fmtN(paid)} (${why}).`, 'money');
    return paid;
}

export function eliminate(s: GameState, p: Player, why: string) {
    p.eliminated = true;
    for (const id of p.states) s.stateOwners[id] = null;
    p.states = [];
    p.buildings = {};
    p.stocks = {};
    p.cash = 0; p.bank = 0; p.loan = 0;
    log(s, `${p.name} is BANKRUPT and out of the game (${why}).`, 'bad');
    updateHospitalFlag(s);
    // if the bankrupt player was mid-turn, their pending decisions die with the turn
    if (s.players[s.currentPlayer]?.id === p.id && s.phase !== 'gameOver') {
        s.pending = null;
        s.phase = 'awaitEndTurn';
    }
    checkWin(s);
}

export function checkWin(s: GameState) {
    if (s.settings.mode !== 'classic' || s.phase === 'gameOver') return;
    const active = s.players.filter(p => !p.eliminated);
    if (active.length === 1) {
        s.winner = active[0].id;
        s.phase = 'gameOver';
        log(s, `${active[0].name} WINS - last player standing!`, 'good');
        return;
    }
    for (const p of active) {
        if (netWorthWithStocks(s, p) >= s.settings.target) {
            s.winner = p.id;
            s.phase = 'gameOver';
            log(s, `${p.name} WINS - net worth ${fmtN(netWorthWithStocks(s, p))} hit the ${fmtN(s.settings.target)} target!`, 'good');
            return;
        }
    }
}

// Loan default rule: past 80% of net worth the bank seizes states; with nothing left to seize,
// a Classic player is out. Continuous players keep fighting.
export function checkLoanDefault(s: GameState, p: Player) {
    if (p.eliminated || p.loan <= 0) return;
    let guard = 0;
    while (p.loan > LOAN_SEIZE_FRAC * Math.max(1, netWorth(p)) && guard++ < 20) {
        if (p.states.length > 0) { seizeState(s, p); continue; }
        if (s.settings.mode === 'classic') { eliminate(s, p, 'loan default'); }
        return;
    }
}

// Collapse check after any health loss.
export function checkCollapse(s: GameState, p: Player) {
    if (p.health > 0 || p.eliminated) return;
    p.health = 0;
    log(s, `${p.name}'s health hits 0 - collapse! ${COLLAPSE_MISSED_TURNS} turns missed, emergency bill ${fmtN(COLLAPSE_BILL)}.`, 'bad');
    let bill = COLLAPSE_BILL;
    if (hasInsurance(p, 'health')) {
        bill = Math.round(bill * 0.3);
        log(s, `Health Cover pays 70% of the emergency bill.`, 'good');
    }
    charge(s, p, bill, 'emergency bill');
    p.health = COLLAPSE_WAKE_HEALTH;
    p.missedTurns += COLLAPSE_MISSED_TURNS;
    p.missReason = 'Recovering from collapse';
}

function driftStocks(s: GameState) {
    for (const def of STOCKS) {
        const st = s.stocks[def.symbol];
        const change = (rng(s) * 2 - 0.9) * def.vol; // slight upward drift
        st.price = Math.max(5, Math.round(st.price * (1 + change)));
        st.history.push(st.price);
        if (st.history.length > 30) st.history.shift();
    }
}

// Daily settlement when a player passes or lands on Start.
export function settleDay(s: GameState, p: Player) {
    p.laps++;
    const lines: string[] = [];
    // salary
    if (p.job) {
        let pay = ALL_JOBS.find(j => j.name === p.job!.name)?.pay[p.job.rank - 1] ?? 0;
        if (hasEffect(s, 'General Strike')) pay = 0;
        if (hasEffect(s, 'Recession')) pay = Math.round(pay * 0.8);
        if (pay > 0) { p.cash += pay; p.totalEarned += pay; lines.push(`salary +${fmtN(pay)}`); }
    }
    // living cost
    let living = LIVING_COST;
    if (hasEffect(s, 'Inflation Spike')) living = Math.round(living * 1.5);
    if (p.holidayPassNext) { living = 0; p.holidayPassNext = false; lines.push('Holiday Pass: no living cost'); }
    if (living > 0) lines.push(`living cost -${fmtN(living)}`);
    p.cash -= living;
    // insurance premium
    if (p.insurance !== 'none') {
        const prem = INSURANCE[p.insurance].perDay;
        p.cash -= prem;
        lines.push(`insurance -${fmtN(prem)}`);
    }
    // bank interest
    if (!hasEffect(s, 'Bank Holiday') && p.bank > 0) {
        let rate = BANK_INTEREST;
        if (p.bankBonusNext) { rate *= 2; p.bankBonusNext = false; lines.push('Bank Bonus: interest doubled'); }
        const interest = Math.floor(p.bank * rate);
        p.bank += interest;
        p.totalEarned += interest;
        lines.push(`bank interest +${fmtN(interest)}`);
    }
    // loan interest
    if (p.loan > 0 && !hasEffect(s, 'Bank Holiday')) {
        let rate = LOAN_INTEREST + (hasEffect(s, 'Recession') ? 0.01 : 0);
        p.loan = Math.ceil(p.loan * (1 + rate));
        lines.push(`loan grows to ${fmtN(p.loan)}`);
    }
    // factory / hospital / stadium income
    let factoryIncome = 0, hospitalIncome = 0, stadiumIncome = 0;
    for (const [sidStr, b] of Object.entries(p.buildings)) {
        const ring = STATES[Number(sidStr)].ring;
        if (b.special) {
            const lvl = b.special.level;
            if (b.special.type === 'factory') factoryIncome += BUILDINGS.factory.ring[ring][lvl - 1].earn;
            if (b.special.type === 'hospital') hospitalIncome += BUILDINGS.hospital.ring[ring][lvl - 1].earn;
            if (b.special.type === 'stadium') stadiumIncome += BUILDINGS.stadium.ring[ring][lvl - 1].earn;
        }
    }
    if (hasEffect(s, 'Market Boom')) factoryIncome *= 2;
    if (hasEffect(s, 'General Strike')) factoryIncome = 0;
    const income = factoryIncome + hospitalIncome + stadiumIncome;
    if (income > 0) {
        p.cash += income; p.totalEarned += income;
        lines.push(`buildings +${fmtN(income)}`);
    }
    // career progression
    if (p.job) {
        p.daysOnJob++;
        if (p.daysOnJob % PROMOTION_DAYS === 0 && p.job.rank < 3) {
            p.job.rank++;
            lines.push(`PROMOTION to rank ${p.job.rank}!`);
            log(s, `${p.name} is promoted to rank ${p.job.rank} (${p.job.name}).`, 'good');
        }
    }
    // health drain
    if (s.hospitalBuilt) {
        p.health = Math.max(0, p.health - HEALTH_DRAIN);
    }
    // global day tick: when everyone has completed the same lap
    const minLaps = Math.min(...s.players.filter(x => !x.eliminated).map(x => x.laps));
    if (1 + minLaps > s.day) {
        s.day = 1 + minLaps;
        driftStocks(s);
        for (const e of s.worldEffects) e.daysLeft--;
        s.worldEffects = s.worldEffects.filter(e => e.daysLeft > 0);
    }
    log(s, `Day ${s.day} for ${p.name}: ${lines.join(', ')}.`, 'info');
    // shortfall handling
    if (p.cash < 0) charge(s, p, -p.cash, 'daily costs');
    checkLoanDefault(s, p);
    checkCollapse(s, p);
    p.peakNetWorth = Math.max(p.peakNetWorth, netWorthWithStocks(s, p));
    checkWin(s);
}

export function startingJob(s: GameState): { name: string; rank: number } {
    const job = STARTER_JOBS[Math.floor(rng(s) * STARTER_JOBS.length)];
    return { name: job.name, rank: 1 };
}

export function jobsAvailable(p: Player) {
    const out = [...STARTER_JOBS];
    for (const d of DEGREES) if (p.degrees.includes(d.name)) out.push(...d.jobs);
    return out;
}

export function salaryOf(p: Player): number {
    if (!p.job) return 0;
    return ALL_JOBS.find(j => j.name === p.job!.name)?.pay[p.job.rank - 1] ?? 0;
}

// Rent owed when landing on a state owned by someone else.
export function rentFor(s: GameState, stateId: number, payer: Player): number {
    if (hasEffect(s, 'Rent Freeze')) return 0;
    const owner = s.players[s.stateOwners[stateId]!];
    const st = STATES[stateId];
    let rent = st.rent;
    const full = st.country && owner.states.length > 0 &&
        STATES.filter(x => x.country === st.country).every(x => s.stateOwners[x.id] === owner.id);
    if (full) rent *= 2;
    const b = owner.buildings[stateId];
    if (b?.rent) {
        const earn = BUILDINGS[b.rent.type].ring[st.ring][b.rent.level - 1].earn;
        rent += earn;
        if (hasEffect(s, 'Housing Boom')) rent = Math.round(rent * 1.25);
    }
    if (hasEffect(s, 'Market Crash')) rent = Math.round(rent * 0.75);
    if (hasEffect(s, 'Tourism Wave')) rent = Math.round(rent * 1.5);
    if (owner.rentContractLeft > 0) {
        // applies to the owner's highest-rent state
        let best = -1, bestRent = -1;
        for (const id of owner.states) {
            const r = STATES[id].rent;
            if (r > bestRent) { bestRent = r; best = id; }
        }
        if (best === stateId) {
            rent = Math.round(rent * 1.5);
            owner.rentContractLeft--;
            log(s, `Rent Contract boosts ${st.name}'s rent by 50%.`, 'card');
        }
    }
    return rent;
}
