// Computer players. nextAiAction returns the single next action for the current (AI) player,
// or null when the AI can't act (waiting on a human). Difficulty changes judgement, not rules.
import type { Action, GameState, Player, TradePayload } from './types';
import { STATES, TILES, BUILDINGS, DEGREES, AIRPORT_FEES, INSURANCE, stateById } from './data';
import { cur, hasEffect, netWorth, netWorthWithStocks, ownsFullCountry, rng } from './util';
import { jobsAvailable, salaryOf } from './economy';
import { buildOptions, tradeValue } from './actions2';

const lvl = (p: Player) => p.aiLevel ?? 'medium';

export function aiTradeAnswer(s: GameState, from: number, to: number, o: TradePayload): boolean {
    const ai = s.players[to];
    const giveVal = tradeValue(s, { giveCash: o.wantCash, giveStates: o.wantStates, giveStocks: o.wantStocks }, to);
    const getVal = tradeValue(s, { giveCash: o.giveCash, giveStates: o.giveStates, giveStocks: o.giveStocks }, from);
    const ratio = lvl(ai) === 'easy' ? 0.9 : lvl(ai) === 'medium' ? 1.05 : 1.15;
    let bonus = 0;
    // hard AI values completing its own countries
    if (lvl(ai) === 'hard') {
        for (const sid of o.giveStates) {
            const c = stateById(sid).country;
            const owned = STATES.filter(x => x.country === c && s.stateOwners[x.id] === to).length;
            if (owned >= 3) bonus += stateById(sid).price * 0.5;
        }
    }
    return getVal + bonus >= giveVal * ratio;
}

function reserve(p: Player): number {
    return lvl(p) === 'easy' ? 1000 : lvl(p) === 'medium' ? 3000 : 5000;
}

export function nextAiAction(s: GameState): Action | null {
    const p = cur(s);
    if (!p.isAI) return null;
    if (p.eliminated) return s.phase === 'awaitEndTurn' ? { type: 'endTurn' } : null;
    const L = lvl(p);
    const r = () => rng(s);

    if (s.phase === 'awaitEndTurn') return { type: 'endTurn' };

    if (s.phase === 'awaitRoll') {
        // hard AI heals up before rolling when low
        if (L !== 'easy' && s.hospitalBuilt && p.health < (L === 'hard' ? 60 : 40) && p.cash + p.bank > 5000) {
            return { type: 'hospitalTravel' };
        }
        return { type: 'roll' };
    }

    const pend = s.pending;
    if (!pend) return { type: 'endTurn' };

    switch (pend.kind) {
        case 'draw': return { type: 'draw' };
        case 'result': case 'none': return { type: 'continue' };
        case 'buyState': {
            const st = STATES[pend.stateId];
            let price = st.price;
            if (pend.discountPct) price = Math.round(price * (1 - pend.discountPct / 100));
            const afford = p.cash + p.bank - reserve(p) >= price;
            if (!afford) return { type: 'buy', yes: false };
            if (L === 'easy') return { type: 'buy', yes: r() < 0.5 };
            // medium/hard: prefer completing countries
            const c = st.country;
            const owned = STATES.filter(x => x.country === c && s.stateOwners[x.id] === p.id).length;
            const want = owned >= 2 || L === 'hard' || r() < 0.7;
            return { type: 'buy', yes: want };
        }
        case 'build': {
            const opts = buildOptions(s, pend.stateId);
            if (opts.length === 0) return { type: 'build', stateId: pend.stateId, building: 'skip' };
            const affordable = opts.filter(o => p.cash + p.bank - reserve(p) >= o.cost);
            if (affordable.length === 0) return { type: 'build', stateId: pend.stateId, building: 'skip' };
            if (L === 'easy') return { type: 'build', stateId: pend.stateId, building: r() < 0.3 ? affordable[0].key : 'skip' };
            // prefer houses/hotels first, then factory; hospital if none on board; stadium when rich
            const pref = ['upgradeRent', 'house', 'hotel', 'factory', s.hospitalBuilt ? 'stadium' : 'hospital', 'stadium', 'upgradeSpecial'];
            pref.sort();
            for (const key of ['upgradeRent', 'house', 'hotel', 'factory', 'hospital', 'stadium', 'upgradeSpecial']) {
                const found = affordable.find(o => o.key === key);
                if (found) {
                    if (key === 'hospital' && s.hospitalBuilt && L !== 'hard') continue;
                    return { type: 'build', stateId: pend.stateId, building: found.key };
                }
            }
            return { type: 'build', stateId: pend.stateId, building: 'skip' };
        }
        case 'court': {
            if (L === 'easy') return { type: 'court', choice: 'pay' };
            const fine = p.pendingCase?.fine ?? 0;
            if (p.job?.name === 'Lawyer') return { type: 'court', choice: 'fight' };
            if (L === 'hard') return { type: 'court', choice: fine >= 1000 ? 'fight' : 'pay' };
            return { type: 'court', choice: fine >= 2000 ? 'fight' : 'pay' };
        }
        case 'jail': {
            if (L === 'hard' && p.cash + p.bank > 8000) return { type: 'jail', choice: 'bail' };
            return { type: 'jail', choice: 'serve' };
        }
        case 'casino': {
            if (L === 'easy') return { type: 'casinoSkip' };
            if (L === 'medium') return r() < 0.3 && p.cash > 5000 ? { type: 'casinoBet', amount: 500 } : { type: 'casinoSkip' };
            return r() < 0.5 && p.cash > 10000 ? { type: 'casinoBet', amount: Math.min(2000, Math.floor(p.cash / 5)) } : { type: 'casinoSkip' };
        }
        case 'airport': return { type: 'flySkip' }; // AI flies only via cards for now
        case 'bank': {
            // deposit spare cash, then leave
            const spare = p.cash - reserve(p) - 2000;
            if (spare > 2000 && L !== 'easy') return { type: 'bank', op: 'deposit', amount: spare };
            if (L === 'hard' && p.insurance === 'none' && s.hospitalBuilt && p.cash + p.bank > 8000) return { type: 'insurance', kind: 'total' };
            return { type: 'bankDone' };
        }
        case 'university': {
            if (L === 'easy') return { type: 'degreeSkip' };
            const salary = salaryOf(p);
            const wish = ['MBBS', 'MBA', 'Law', 'Engineering', 'Pilot license', 'Arts'];
            for (const name of L === 'hard' ? wish : ['MBA', 'Engineering', 'Arts']) {
                const d = DEGREES.find(x => x.name === name)!;
                if (p.degrees.includes(name)) continue;
                let price = d.price;
                if (hasEffect(s, 'Education Drive')) price = Math.round(price * 0.75);
                if (p.heldCards.includes('Scholarship')) price = Math.round(price * 0.5);
                const bestPay = Math.max(...d.jobs.flatMap(j => j.pay));
                if (bestPay > salary * 2 && p.cash + p.bank - reserve(p) >= price * 1.5) {
                    return { type: 'degree', name };
                }
            }
            return { type: 'degreeSkip' };
        }
        case 'stock': {
            if (L !== 'hard') return { type: 'stockDone' };
            // hard: buy the biggest dipper, sell the biggest gainer
            let buy: string | null = null, buyDelta = 0;
            let sell: string | null = null, sellDelta = 0;
            for (const [sym, st] of Object.entries(s.stocks)) {
                const base = st.history[0];
                const d = (st.price - base) / base;
                if (d < buyDelta) { buyDelta = d; buy = sym; }
                if (d > sellDelta) { sellDelta = d; sell = sym; }
            }
            if (sell && sellDelta > 0.25 && (p.stocks[sell] ?? 0) > 0) return { type: 'stock', op: 'sell', symbol: sell, qty: p.stocks[sell] };
            if (buy && buyDelta < -0.1 && p.cash > reserve(p) + 5000) {
                const qty = Math.min(10, Math.floor((p.cash - reserve(p)) / s.stocks[buy].price / 2));
                if (qty > 0) return { type: 'stock', op: 'buy', symbol: buy, qty };
            }
            return { type: 'stockDone' };
        }
        case 'hospital': {
            if (p.health >= 95) return { type: 'hospital', treatment: 'leave' };
            if (p.health <= 40 && p.cash + p.bank > 2000) return { type: 'hospital', treatment: 'full' };
            if (p.health <= 75 && p.cash + p.bank > 3000) return { type: 'hospital', treatment: 'checkup' };
            return { type: 'hospital', treatment: L === 'easy' ? 'leave' : (p.cash > 4000 ? 'full' : 'leave') };
        }
        case 'pickJob': {
            const jobs = jobsAvailable(p);
            const best = jobs.reduce((a: any, b: any) => (b.pay[0] > a.pay[0] ? b : a), jobs[0]);
            return { type: 'pickJob', jobName: best.name };
        }
        case 'pickPlayer': {
            // Partner Offer: pick the weakest opponent (spreads the wealth least dangerously)
            const others = s.players.filter(x => x.id !== p.id && !x.eliminated);
            const target = others.reduce((a, b) => (netWorthWithStocks(s, a) < netWorthWithStocks(s, b) ? a : b));
            return { type: 'pickPlayer', playerId: target.id };
        }
        case 'upgradePick': {
            for (const [sidStr, b] of Object.entries(p.buildings)) {
                if (b.rent && b.rent.level < 3) return { type: 'upgradePick', stateId: Number(sidStr), slot: 'rent' };
                if (b.special && b.special.level < 3) return { type: 'upgradePick', stateId: Number(sidStr), slot: 'special' };
            }
            return { type: 'continue' } as any; // shouldn't happen; card guards eligibility
        }
        case 'freeHouse': {
            const eligible = p.states.filter(id => !p.buildings[id]?.rent && ownsFullCountry(s, p.id, id));
            if (eligible.length === 0) return { type: 'continue' } as any;
            const best = eligible.reduce((a, b) => (STATES[a].price > STATES[b].price ? a : b));
            return { type: 'freeHouse', stateId: best };
        }
        case 'teleportPick': {
            const ringStates = STATES.filter(st => pend.mode === 'beach' ? st.ring === 'Outer' : true);
            const unowned = ringStates.filter(st => s.stateOwners[st.id] === null);
            const target = unowned.length > 0
                ? unowned.reduce((a, b) => (a.price > b.price ? a : b))
                : ringStates[0];
            return { type: 'teleport', stateId: target.id };
        }
        case 'tradeOffer': return null; // AI never receives its own trade modal
    }
    return null;
}
