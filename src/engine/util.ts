// RNG (seeded, save-safe) + small helpers.
import type { GameState, Player } from './types';
import { STATES, COUNTRIES, stateById, statesOfCountry } from './data';

export function rng(state: GameState): number {
    // mulberry32 over seed+calls
    state.rngCalls++;
    let t = (state.rngSeed + state.rngCalls * 0x6d2b79f5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const rollDie = (s: GameState) => 1 + Math.floor(rng(s) * 6);
export const pick = <T,>(s: GameState, arr: T[]): T => arr[Math.floor(rng(s) * arr.length)];

export function shuffle<T>(s: GameState, arr: T[]): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng(s) * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

export const cur = (s: GameState): Player => s.players[s.currentPlayer];

export function log(s: GameState, text: string, kind: 'info' | 'money' | 'card' | 'bad' | 'good' = 'info') {
    s.log.push({ day: s.day, text, kind });
    if (s.log.length > 300) s.log.splice(0, s.log.length - 300);
}

export function ownsFullCountry(s: GameState, playerId: number, stateId: number): boolean {
    const country = stateById(stateId).country;
    return statesOfCountry(country).every(id => s.stateOwners[id] === playerId);
}

export function ownedCountries(s: GameState, playerId: number): string[] {
    return COUNTRIES.filter(c => statesOfCountry(c.name).every(id => s.stateOwners[id] === playerId)).map(c => c.name);
}

export function buildingsPaid(p: Player): number {
    return Object.values(p.buildings).reduce((a, b) => a + (b.rent?.paid ?? 0) + (b.special?.paid ?? 0), 0);
}

export function netWorth(p: Player): number {
    const statesVal = p.states.reduce((a, id) => a + STATES[id].price, 0);
    const stockVal = 0; // stocks excluded from loan math stability; counted via cash value at sale
    return p.cash + p.bank + statesVal + buildingsPaid(p) + stockVal - p.loan;
}

export function netWorthWithStocks(s: GameState, p: Player): number {
    const stockVal = Object.entries(p.stocks).reduce((a, [sym, q]) => a + q * (s.stocks[sym]?.price ?? 0), 0);
    return netWorth(p) + stockVal;
}

export const effect = (s: GameState, type: string) => s.worldEffects.find(e => e.type === type);
export const hasEffect = (s: GameState, type: string) => !!effect(s, type);

export function hasInsurance(p: Player, kind: 'health' | 'asset'): boolean {
    return p.insurance === kind || p.insurance === 'total';
}

// Highest-priced state owned by player, or -1.
export function highestState(p: Player): number {
    let best = -1;
    for (const id of p.states) if (best < 0 || STATES[id].price > STATES[best].price) best = id;
    return best;
}
