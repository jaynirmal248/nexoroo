// Building, trades, and the small pick-type pendings.
import type { Action, GameState, TradePayload } from './types';
import { STATES, BUILDINGS, BuildingName, STARTER_JOBS, DEGREES, TILES } from './data';
import { cur, hasEffect, log, ownsFullCountry } from './util';
import { charge, checkWin, earn, fmtN } from './economy';
import { resolveTile, beginTurn } from './game';
import { aiTradeAnswer } from './ai';

const done = (s: GameState) => { s.pending = null; s.phase = 'awaitEndTurn'; checkWin(s); };

export function buildCost(s: GameState, name: BuildingName, ring: 'Outer' | 'Middle' | 'Center', level: number, playerHeld: string[]): number {
    let cost = BUILDINGS[name].ring[ring][level - 1].cost;
    if (hasEffect(s, 'Inflation Spike')) cost = Math.round(cost * 1.2);
    if (playerHeld.includes('Flash Sale')) cost = Math.round(cost * 0.5);
    return cost;
}

// What can be built on a state right now? Returns option list for UI + AI.
export interface BuildOption { key: string; label: string; cost: number }
export function buildOptions(s: GameState, stateId: number): BuildOption[] {
    const p = cur(s);
    const st = STATES[stateId];
    if (s.stateOwners[stateId] !== p.id) return [];
    if (!ownsFullCountry(s, p.id, stateId)) return [];
    const b = p.buildings[stateId] ?? {};
    const out: BuildOption[] = [];
    if (!b.rent) {
        out.push({ key: 'house', label: `House L1 (+${fmtN(BUILDINGS.house.ring[st.ring][0].earn)} rent)`, cost: buildCost(s, 'house', st.ring, 1, p.heldCards) });
    } else if (b.rent.type === 'house' && b.rent.level < 3) {
        const nl = b.rent.level + 1;
        out.push({ key: 'upgradeRent', label: `House L${nl} (+${fmtN(BUILDINGS.house.ring[st.ring][nl - 1].earn)} rent)`, cost: buildCost(s, 'house', st.ring, nl, p.heldCards) });
    } else if (b.rent.type === 'house' && b.rent.level === 3) {
        out.push({ key: 'hotel', label: `Hotel L1 (+${fmtN(BUILDINGS.hotel.ring[st.ring][0].earn)} rent, replaces house)`, cost: buildCost(s, 'hotel', st.ring, 1, p.heldCards) });
    } else if (b.rent.type === 'hotel' && b.rent.level < 3) {
        const nl = b.rent.level + 1;
        out.push({ key: 'upgradeRent', label: `Hotel L${nl} (+${fmtN(BUILDINGS.hotel.ring[st.ring][nl - 1].earn)} rent)`, cost: buildCost(s, 'hotel', st.ring, nl, p.heldCards) });
    }
    if (!b.special) {
        for (const name of ['factory', 'hospital', 'stadium'] as BuildingName[]) {
            const earn = BUILDINGS[name].ring[st.ring][0].earn;
            out.push({ key: name, label: `${name[0].toUpperCase() + name.slice(1)} L1 (${fmtN(earn)}/day)`, cost: buildCost(s, name, st.ring, 1, p.heldCards) });
        }
    } else if (b.special.level < 3) {
        const nl = b.special.level + 1;
        const t = b.special.type;
        out.push({ key: 'upgradeSpecial', label: `${t[0].toUpperCase() + t.slice(1)} L${nl} (${fmtN(BUILDINGS[t].ring[st.ring][nl - 1].earn)}/day)`, cost: buildCost(s, t, st.ring, nl, p.heldCards) });
    }
    return out;
}

export function actBuild(s: GameState, a: Action) {
    if (a.type === 'setFee') {
        const p = cur(s);
        const b = p.buildings[a.stateId]?.special;
        if (b?.type === 'hospital') {
            b.feeMult = a.mult;
            log(s, `${p.name} sets the ${STATES[a.stateId].name} hospital fee to ${a.mult}x.`, 'info');
        }
        return;
    }
    if (a.type !== 'build') return;
    if (s.pending?.kind !== 'build') return;
    const p = cur(s);
    const stateId = s.pending.stateId;
    if (a.building === 'skip') { done(s); return; }
    const st = STATES[stateId];
    const b = p.buildings[stateId] ?? {};
    const opts = buildOptions(s, stateId);
    const opt = opts.find(o => o.key === a.building);
    if (!opt) { log(s, 'That building is not available here.', 'bad'); return; }
    if (p.cash + p.bank < opt.cost) { log(s, `${p.name} cannot afford it (${fmtN(opt.cost)}).`, 'bad'); return; }
    charge(s, p, opt.cost, opt.label);
    if (p.heldCards.includes('Flash Sale')) p.heldCards = p.heldCards.filter(c => c !== 'Flash Sale');
    if (a.building === 'house') b.rent = { type: 'house', level: 1, paid: opt.cost };
    else if (a.building === 'hotel') {
        const prev = b.rent?.paid ?? 0;
        b.rent = { type: 'hotel', level: 1, paid: prev + opt.cost };
    } else if (a.building === 'upgradeRent' && b.rent) { b.rent.level++; b.rent.paid += opt.cost; }
    else if (a.building === 'upgradeSpecial' && b.special) { b.special.level++; b.special.paid += opt.cost; }
    else if (['factory', 'hospital', 'stadium'].includes(a.building)) {
        b.special = { type: a.building as any, level: 1, paid: opt.cost, feeMult: 1 };
        if (a.building === 'hospital') {
            s.hospitalBuilt = true;
            log(s, 'A hospital now exists - health bars start draining. Stay healthy!', 'bad');
        }
    }
    p.buildings[stateId] = b;
    log(s, `${p.name} builds ${opt.label} on ${st.name} (-${fmtN(opt.cost)}).`, 'good');
    done(s);
}

// ---------- Trading ----------
export function tradeValue(s: GameState, offer: Pick<TradePayload, 'giveCash' | 'giveStates' | 'giveStocks'>, fromPlayer: number): number {
    let v = offer.giveCash;
    for (const sid of offer.giveStates) {
        const b = s.players[fromPlayer].buildings[sid];
        v += STATES[sid].price + (b?.rent?.paid ?? 0) + (b?.special?.paid ?? 0);
    }
    for (const [sym, q] of Object.entries(offer.giveStocks)) v += q * (s.stocks[sym]?.price ?? 0);
    return v;
}

export function tradeValid(s: GameState, from: number, to: number, o: TradePayload): string | null {
    const A = s.players[from], B = s.players[to];
    if (A.inJail || B.inJail || A.pendingCase || B.pendingCase) return 'Assets are frozen while a player is in jail or has an active case.';
    if (o.giveCash > A.cash + A.bank) return 'You do not hold that much.';
    if (o.wantCash > B.cash + B.bank) return `${B.name} does not hold that much.`;
    if (!o.giveStates.every(id => s.stateOwners[id] === from)) return 'You do not own all offered states.';
    if (!o.wantStates.every(id => s.stateOwners[id] === to)) return `${B.name} does not own all requested states.`;
    for (const [sym, q] of Object.entries(o.giveStocks)) if ((A.stocks[sym] ?? 0) < q) return `You do not hold ${q} ${sym}.`;
    for (const [sym, q] of Object.entries(o.wantStocks)) if ((B.stocks[sym] ?? 0) < q) return `${B.name} does not hold ${q} ${sym}.`;
    if (o.giveCash + o.giveStates.length + Object.keys(o.giveStocks).length === 0) return 'Offer something.';
    return null;
}

function applyTrade(s: GameState, from: number, to: number, o: TradePayload) {
    const A = s.players[from], B = s.players[to];
    const moveCash = (amt: number, giver: typeof A, taker: typeof A) => {
        let left = amt;
        const c = Math.min(giver.cash, left); giver.cash -= c; left -= c;
        if (left > 0) { giver.bank -= left; }
        taker.cash += amt;
    };
    moveCash(o.giveCash, A, B);
    moveCash(o.wantCash, B, A);
    for (const sid of o.giveStates) {
        s.stateOwners[sid] = to;
        A.states = A.states.filter(x => x !== sid);
        B.states.push(sid);
        if (A.buildings[sid]) { B.buildings[sid] = A.buildings[sid]; delete A.buildings[sid]; }
    }
    for (const sid of o.wantStates) {
        s.stateOwners[sid] = from;
        B.states = B.states.filter(x => x !== sid);
        A.states.push(sid);
        if (B.buildings[sid]) { A.buildings[sid] = B.buildings[sid]; delete B.buildings[sid]; }
    }
    for (const [sym, q] of Object.entries(o.giveStocks)) {
        A.stocks[sym] = (A.stocks[sym] ?? 0) - q;
        B.stocks[sym] = (B.stocks[sym] ?? 0) + q;
    }
    for (const [sym, q] of Object.entries(o.wantStocks)) {
        B.stocks[sym] = (B.stocks[sym] ?? 0) - q;
        A.stocks[sym] = (A.stocks[sym] ?? 0) + q;
    }
    log(s, `Deal done between ${A.name} and ${B.name}.`, 'good');
    checkWin(s);
}

// AI evaluation is in ai.ts; here we either ask a human or auto-answer for AI.
export function actTrade(s: GameState, to: number, offer: TradePayload) {
    const from = s.currentPlayer;
    if (s.pending) return;
    if (s.phase !== 'awaitRoll' && s.phase !== 'awaitEndTurn') return;
    const err = tradeValid(s, from, to, offer);
    if (err) { log(s, `Trade refused: ${err}`, 'bad'); return; }
    const target = s.players[to];
    if (target.isAI) {
        if (aiTradeAnswer(s, from, to, offer)) { applyTrade(s, from, to, offer); log(s, `${target.name} accepts the deal.`, 'good'); }
        else log(s, `${target.name} declines the deal.`, 'info');
        return;
    }
    s.pending = { kind: 'tradeOffer', from, offer };
    s.currentPlayer = to; // the receiving human decides
    s.phase = 'resolving';
}

export function actTradeAnswer(s: GameState, accept: boolean) {
    if (s.pending?.kind !== 'tradeOffer') return;
    const { from, offer } = s.pending;
    const to = s.currentPlayer;
    const err = tradeValid(s, from, to, offer);
    if (accept && !err) { applyTrade(s, from, to, offer); }
    else log(s, `${s.players[to].name} declines the deal.`, 'info');
    s.pending = null;
    // hand the turn back to the proposer
    s.currentPlayer = from;
    s.phase = s.players[from].eliminated ? 'awaitEndTurn' : 'awaitEndTurn';
}

// ---------- Small pick pendings ----------
export function actMisc(s: GameState, a: Action) {
    const p = cur(s);
    const pend = s.pending;
    if (!pend) return;
    if (a.type === 'pickJob' && pend.kind === 'pickJob') {
        const job = [...STARTER_JOBS, ...DEGREES.filter(d => p.degrees.includes(d.name)).flatMap(d => d.jobs)]
            .find(j => j.name === a.jobName);
        if (!job) return;
        p.job = { name: job.name, rank: 1 };
        p.daysOnJob = 0;
        p.pendingLayoff = false;
        log(s, `${p.name} starts work as a ${job.name}.`, 'good');
        s.pending = null;
        // continue the turn flow
        beginTurn(s);
        return;
    }
    if (a.type === 'pickPlayer' && pend.kind === 'pickPlayer') {
        const other = s.players[a.playerId];
        if (!other || other.id === p.id || other.eliminated) return;
        earn(s, p, pend.amount, 'Partner Offer');
        earn(s, other, pend.amount, 'Partner Offer');
        s.pending = { kind: 'result', title: 'Partner Offer', lines: [`${p.name} and ${other.name} each collect ${fmtN(pend.amount)}.`] };
        return;
    }
    if (a.type === 'upgradePick' && pend.kind === 'upgradePick') {
        const b = p.buildings[a.stateId];
        const slot = a.slot === 'rent' ? b?.rent : b?.special;
        if (!slot || slot.level >= 3) return;
        slot.level++;
        log(s, `Builder's Gift upgrades ${STATES[a.stateId].name}'s ${slot.type} to level ${slot.level} - free.`, 'card');
        s.pending = { kind: 'result', title: "Builder's Gift", lines: [`${STATES[a.stateId].name}: ${slot.type} upgraded to level ${slot.level}.`] };
        return;
    }
    if (a.type === 'freeHouse' && pend.kind === 'freeHouse') {
        const ok = p.states.includes(a.stateId) && !p.buildings[a.stateId]?.rent && ownsFullCountry(s, p.id, a.stateId);
        if (!ok) return;
        const b = p.buildings[a.stateId] ?? {};
        b.rent = { type: 'house', level: 1, paid: 0 };
        p.buildings[a.stateId] = b;
        log(s, `Free House built on ${STATES[a.stateId].name}.`, 'card');
        s.pending = { kind: 'result', title: 'Free House', lines: [`A house rises on ${STATES[a.stateId].name}, free of charge.`] };
        return;
    }
    if (a.type === 'teleport' && pend.kind === 'teleportPick') {
        const st = STATES[a.stateId];
        if (!st) return;
        if (pend.mode === 'beach' && st.ring !== 'Outer') return;
        const tile = TILES.find(t => t.kind === 'state' && t.stateId === a.stateId);
        if (!tile) return;
        p.position = tile.id;
        log(s, `${p.name} teleports to ${st.name}.`, 'card');
        if (pend.mode === 'beach') {
            // no rent this time; if unowned, offer to buy; else nothing
            if (s.stateOwners[a.stateId] === null) { s.pending = { kind: 'buyState', stateId: a.stateId }; }
            else { done(s); }
            return;
        }
        // freeFlight: resolve the tile fully (buy offer / rent / etc.)
        s.pending = null;
        resolveTile(s);
        return;
    }
}
