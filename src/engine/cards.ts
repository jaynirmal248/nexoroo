// Foryn (personal) and Zephyr (world) card effects. Exact card text lives in data.ts.
import type { GameState, Player } from './types';
import { FORYN, ZEPHYR, STADIUM_EVENT, STATES, TILES } from './data';
import { charge, earn, checkCollapse, fmtN, salaryOf } from './economy';
import { cur, hasInsurance, log, rollDie } from './util';

function healthHit(s: GameState, p: Player, amount: number) {
    p.health = Math.max(0, p.health - amount);
    checkCollapse(s, p);
}

// Returns a result pending (title + lines) or sets a follow-up pending on the state.
export function applyForyn(s: GameState, cardIndex: number): { title: string; lines: string[] } {
    const card = FORYN[cardIndex];
    const p = cur(s);
    const L: string[] = [];
    const keep = () => { if (!p.heldCards.includes(card.name)) p.heldCards.push(card.name); };
    switch (card.name) {
        case 'Golden Ticket': earn(s, p, 10000, 'Golden Ticket'); L.push('+10,000 cash.'); break;
        case 'Lottery Rollover': earn(s, p, 20000, 'Lottery Rollover'); L.push('+20,000 cash.'); break;
        case 'Viral Moment': earn(s, p, 6000, 'Viral Moment'); L.push('+6,000 cash.'); break;
        case 'Long-Lost Uncle': earn(s, p, 8000, 'Long-Lost Uncle'); L.push('+8,000 cash.'); break;
        case 'Treasure Map': {
            const d = rollDie(s);
            const amt = d * 2000;
            earn(s, p, amt, 'Treasure Map');
            L.push(`You rolled a ${d}: +${fmtN(amt)}.`);
            break;
        }
        // Fines go through the Court.
        case 'Parking Frenzy': case 'Noise Complaint': case 'Speed Trap': case 'Littering Lord': {
            if (p.heldCards.includes('Charity Day')) {
                p.heldCards = p.heldCards.filter(c => c !== 'Charity Day');
                L.push('Charity Day cancels the fine. Lucky you.');
                break;
            }
            const fine = card.name === 'Parking Frenzy' ? 500 : card.name === 'Noise Complaint' ? 1200 : card.name === 'Speed Trap' ? 2000 : 800;
            p.pendingCase = { label: card.name, fine, source: 'Foryn card' };
            s.pending = { kind: 'court' };
            return { title: '', lines: [] };
        }
        case 'Bulk Discount': keep(); L.push('Kept: your next state purchase costs 25% less.'); break;
        case 'Flash Sale': keep(); L.push('Kept: your next building costs 50% less.'); break;
        case 'Partner Offer':
            s.pending = { kind: 'pickPlayer', purpose: 'partnerOffer', amount: 3000 };
            return { title: '', lines: [] };
        case 'Rent Contract': p.rentContractLeft = 2; L.push('Your highest-rent state earns +50% rent on the next 2 collections.'); break;
        case 'Bank Bonus': p.bankBonusNext = true; L.push('Your bank interest is doubled on your next lap.'); break;
        case 'Pickpocket': {
            const loss = Math.min(5000, Math.round(p.cash * 0.10));
            if (hasInsurance(p, 'asset')) L.push(`Asset Cover pays back the ${fmtN(loss)} pickpocketed.`);
            else { p.cash -= loss; L.push(`-${fmtN(loss)} cash.`); }
            break;
        }
        case 'Cyber Heist': {
            const loss = Math.min(10000, Math.round(p.bank * 0.15));
            if (hasInsurance(p, 'asset')) L.push(`Asset Cover pays back the ${fmtN(loss)} stolen.`);
            else { p.bank -= loss; L.push(`-${fmtN(loss)} from your bank account.`); }
            break;
        }
        case 'Con Artist': {
            const loss = Math.min(3000, p.cash);
            if (hasInsurance(p, 'asset')) L.push(`Asset Cover pays back the ${fmtN(loss)} conned.`);
            else { p.cash -= loss; L.push(`-${fmtN(loss)} cash.`); }
            break;
        }
        case 'Lost Wallet': {
            if (hasInsurance(p, 'asset')) L.push('Asset Cover pays back the 2,500.');
            else { charge(s, p, 2500, 'Lost Wallet'); L.push('-2,500.'); }
            break;
        }
        case "Builder's Gift":
            if (Object.keys(p.buildings).length === 0) { L.push('You own no buildings - the gift expires.'); break; }
            s.pending = { kind: 'upgradePick' };
            return { title: '', lines: [] };
        case 'Free House': {
            const eligible = p.states.filter(id => {
                const b = p.buildings[id];
                return !b?.rent && fullOwn(s, p, id);
            });
            if (eligible.length === 0) { L.push('No state you can build a house on - the card expires.'); break; }
            s.pending = { kind: 'freeHouse' };
            return { title: '', lines: [] };
        }
        case 'Promotion Letter':
            if (p.job && p.job.rank < 3) { p.job.rank++; L.push(`Promoted to rank ${p.job.rank}!`); }
            else L.push('No promotion available right now.');
            break;
        case 'Scholarship': keep(); L.push('Kept: your next degree costs 50% less.'); break;
        case 'Company Downsizing': case 'Boss Says Bye': case 'Startup Shutdown': {
            const sev = card.name === 'Boss Says Bye' ? 1000 : card.name === 'Startup Shutdown' ? 3000 : 0;
            p.job = null; p.daysOnJob = 0; p.pendingLayoff = true;
            if (sev > 0) { earn(s, p, sev, 'severance'); L.push(`Laid off. Severance +${fmtN(sev)}. Pick a new job at your next turn.`); }
            else L.push('Laid off. No pay until you pick a new job at your next turn.');
            break;
        }
        case 'Food Poisoning': healthHit(s, p, 20); L.push('Health -20.'); break;
        case 'Sprained Ankle': {
            healthHit(s, p, 15);
            let bill = 1500;
            if (hasInsurance(p, 'health')) { bill = Math.round(bill * 0.3); L.push('Health Cover pays 70% of the bill.'); }
            charge(s, p, bill, 'medical bill');
            L.push(`Health -15, bill -${fmtN(bill)}.`);
            break;
        }
        case 'Flu Season': healthHit(s, p, 25); L.push('Health -25.'); break;
        case 'Emergency Surgery': {
            healthHit(s, p, 40);
            let bill = 6000;
            if (hasInsurance(p, 'health')) { bill = Math.round(bill * 0.3); L.push('Health Cover pays 70% of the surgery.'); }
            charge(s, p, bill, 'emergency surgery');
            p.health = 100;
            p.missedTurns += 1; p.missReason = 'Surgery recovery';
            L.push(`Health -40 then surgery back to 100. Bill -${fmtN(bill)}. You miss 1 turn.`);
            break;
        }
        case 'Free Health Camp': p.health = Math.min(100, p.health + 30); L.push('Health +30.'); break;
        case 'Surprise Audit': {
            const amt = Math.min(15000, Math.round((p.cash + p.bank) * 0.10));
            charge(s, p, amt, 'surprise audit');
            L.push(`-${fmtN(amt)}.`);
            break;
        }
        case 'Clean Books': earn(s, p, 2000, 'tax refund'); L.push('+2,000 refund.'); break;
        case 'Missing Paperwork': charge(s, p, 4000, 'paperwork penalty'); L.push('-4,000.'); break;
        case 'Free Flight': s.pending = { kind: 'teleportPick', mode: 'freeFlight' }; return { title: '', lines: [] };
        case 'Upgraded Seat': keep(); L.push('Kept: your next airport trip is free.'); break;
        case 'Tailwind': {
            // advance to the next unowned state along the path
            let found = -1;
            for (let step = 1; step <= TILES.length; step++) {
                const t = TILES[(p.position + step) % TILES.length];
                if (t.kind === 'state' && s.stateOwners[t.stateId!] === null) { found = t.stateId!; break; }
            }
            if (found < 0) { L.push('No unowned states left on the board.'); break; }
            moveToState(s, found);
            s.pending = { kind: 'buyState', stateId: found, discountPct: 20 };
            return { title: '', lines: [] };
        }
        case 'Beach Teleport': s.pending = { kind: 'teleportPick', mode: 'beach' }; return { title: '', lines: [] };
        case 'Holiday Pass': p.holidayPassNext = true; L.push('No living cost on your next lap.'); break;
        case 'Payday Surprise': {
            if (!p.job) { L.push('You are unemployed - nothing.'); break; }
            const amt = 3 * salaryOf(p);
            earn(s, p, amt, 'Payday Surprise');
            L.push(`+${fmtN(amt)} (3 days of salary).`);
            break;
        }
        case 'Charity Day':
            charge(s, p, 1000, 'Charity Day');
            keep();
            L.push('Paid 1,000. Kept: your next fine is cancelled.');
            break;
        default: L.push('Nothing happens.');
    }
    return { title: card.name, lines: L };
}

function fullOwn(s: GameState, p: Player, stateId: number) {
    const country = STATES[stateId].country;
    return STATES.filter(x => x.country === country).every(x => s.stateOwners[x.id] === p.id);
}
function moveToState(s: GameState, stateId: number) {
    const p = cur(s);
    const tile = TILES.find(t => t.kind === 'state' && t.stateId === stateId);
    if (tile) p.position = tile.id;
}

export function applyZephyr(s: GameState, cardIndex: number): { title: string; lines: string[] } {
    const card = ZEPHYR[cardIndex];
    const L: string[] = [];
    const everyone = (fn: (p: Player) => void) => s.players.forEach(p => { if (!p.eliminated) fn(p); });
    const addEffect = (type: string, days: number) => { s.worldEffects.push({ type, daysLeft: days }); };
    switch (card.name) {
        case 'Market Crash':
            everyone(p => { const loss = Math.round(p.bank * 0.10); p.bank -= loss; });
            addEffect('Market Crash', 1);
            L.push('Everyone loses 10% of bank balance. Rents -25% for 1 day.');
            break;
        case 'Market Boom':
            everyone(p => { const gain = Math.min(5000, Math.round(p.bank * 0.05)); p.bank += gain; p.totalEarned += gain; });
            addEffect('Market Boom', 1);
            L.push('Everyone gains 5% of bank balance (max 5,000). Factory income doubled for 1 day.');
            break;
        case 'Tax Season':
            everyone(p => { const tax = Math.min(10000, Math.max(500, Math.round(p.cash * 0.05))); charge(s, p, tax, 'Tax Season'); });
            L.push('Everyone pays 5% of cash in hand (min 500, max 10,000).');
            break;
        case 'Rent Freeze': addEffect('Rent Freeze', 1); L.push('No rent for 1 day.'); break;
        case 'Inflation Spike': addEffect('Inflation Spike', 2); L.push('Living cost +50%, building costs +20% for 2 days.'); break;
        case 'Festival Bonus':
            everyone(p => { earn(s, p, 1500, 'Festival Bonus'); });
            payStadiumEvents(s, L);
            break;
        case 'Recession': addEffect('Recession', 2); L.push('Salaries -20%, loan interest +1% for 2 days.'); break;
        case 'General Strike': addEffect('General Strike', 1); L.push('No salary or factory income for 1 day.'); break;
        case 'Epidemic':
            everyone(p => healthHit(s, p, 20));
            addEffect('Epidemic', 2);
            L.push('Everyone loses 20 health. Hospital fees doubled for 2 days.');
            break;
        case 'Tourism Wave':
            addEffect('Tourism Wave', 1);
            payStadiumEvents(s, L);
            L.push('Rents +50% and airport trips free for 1 day.');
            break;
        case 'Housing Boom': addEffect('Housing Boom', 1); L.push('House and hotel rents +25% for 1 day.'); break;
        case 'Bank Holiday': addEffect('Bank Holiday', 1); L.push('No interest paid or charged for 1 day.'); break;
        case 'Fuel Crisis': addEffect('Fuel Crisis', 2); L.push('Airport fees doubled for 2 days.'); break;
        case 'Education Drive': addEffect('Education Drive', 2); L.push('Degree prices -25% for 2 days.'); break;
        case 'Storm Season':
            everyone(p => {
                const count = Object.values(p.buildings).reduce((a, b) => a + (b.rent ? 1 : 0) + (b.special ? 1 : 0), 0);
                if (count === 0) return;
                if (hasInsurance(p, 'asset')) log(s, `${p.name}'s Asset Cover absorbs the storm.`, 'good');
                else charge(s, p, 500 * count, 'Storm Season');
            });
            L.push('Everyone pays 500 per building they own (Asset Cover pays nothing).');
            break;
        default: L.push('Nothing happens.');
    }
    return { title: card.name, lines: L };
}

function payStadiumEvents(s: GameState, L: string[]) {
    for (const p of s.players) {
        if (p.eliminated) continue;
        for (const [sidStr, b] of Object.entries(p.buildings)) {
            if (b.special?.type === 'stadium') {
                const ring = STATES[Number(sidStr)].ring;
                const bonus = STADIUM_EVENT[ring][b.special.level - 1];
                earn(s, p, bonus, 'stadium event bonus');
                L.push(`${p.name}'s stadium pays ${fmtN(bonus)}.`);
            }
        }
    }
}
