// NEXORO world data. Numbers come from the locked spec doc (NEXORO v1 draft decks & economy).
import type { Ring, Tile, TileKind } from './types';

export const r50 = (x: number) => Math.round(x / 50) * 50;
export const r10 = (x: number) => Math.round(x / 10) * 10;

export interface CountryDef { name: string; ring: Ring; base: number; states: string[]; color: string }
export const COUNTRIES: CountryDef[] = [
    { name: 'Vexmar', ring: 'Outer', base: 2000, states: ['Vexal', 'Marusk', 'Keldor', 'Branthe', 'Sovix'], color: '#e05656' },
    { name: 'Qorun', ring: 'Outer', base: 2600, states: ['Qelra', 'Ornath', 'Uvrik', 'Zarnok', 'Thessel'], color: '#e08a3c' },
    { name: 'Drazek', ring: 'Outer', base: 3200, states: ['Dravo', 'Azken', 'Krexil', 'Vohmar', 'Zilnek'], color: '#d8b93a' },
    { name: 'Skelva', ring: 'Outer', base: 4000, states: ['Skarn', 'Elvok', 'Vathis', 'Krenza', 'Olvik'], color: '#7bc24a' },
    { name: 'Ulmara', ring: 'Middle', base: 6000, states: ['Ulven', 'Maroq', 'Iskar', 'Valdune', 'Quessa'], color: '#3fbf8f' },
    { name: 'Thesyn', ring: 'Middle', base: 7000, states: ['Tharix', 'Esvan', 'Nythor', 'Sylvek', 'Onrix'], color: '#38b6c9' },
    { name: 'Obrax', ring: 'Middle', base: 8200, states: ['Obrim', 'Raxol', 'Xenka', 'Vultar', 'Myrax'], color: '#4a90d9' },
    { name: 'Melyndra', ring: 'Middle', base: 9500, states: ['Melys', 'Andrix', 'Loreth', 'Vexana', 'Drimel'], color: '#6a6ee0' },
    { name: 'Cyphros', ring: 'Middle', base: 11000, states: ['Cyphen', 'Rhosta', 'Ilvyn', 'Zephra', 'Korvyn'], color: '#9a5be0' },
    { name: 'Navax', ring: 'Middle', base: 13000, states: ['Navril', 'Axoren', 'Velka', 'Tornex', 'Zavyr'], color: '#c953b8' },
    { name: 'Zaivion', ring: 'Center', base: 20000, states: ['Zaivis', 'Ivonel', 'Aurex', 'Thalyra', 'Vesqor'], color: '#e04f7e' },
    { name: 'Auralith', ring: 'Center', base: 28000, states: ['Aurin', 'Lithora', 'Elyssar', 'Vornai', 'Xalith'], color: '#f0c040' },
];

const MULT = [1.0, 1.1, 1.2, 1.3, 1.5];

export interface StateDef { id: number; name: string; country: string; ring: Ring; price: number; rent: number }
export const STATES: StateDef[] = [];
COUNTRIES.forEach(c => c.states.forEach((s, i) => {
    const price = r50(c.base * MULT[i]);
    STATES.push({ id: STATES.length, name: s, country: c.name, ring: c.ring, price, rent: r10(price * 0.08) });
}));
export const stateById = (id: number) => STATES[id];
export const countryOf = (stateId: number) => COUNTRIES.find(c => c.name === STATES[stateId].country)!;
export const statesOfCountry = (country: string) => STATES.filter(s => s.country === country).map(s => s.id);

// ---------- Board path ----------
// The path is a spiral: outer ring loop, then middle, then center, then back to Start.
// A lap (passing Start) = one in-game day.

interface SpecialSpec { kind: TileKind; ring: Ring; label: string }
const SPECIALS: Record<string, SpecialSpec> = {
    start: { kind: 'start', ring: 'Outer', label: 'START' },
    bank: { kind: 'bank', ring: 'Outer', label: 'Bank' },
    airportO: { kind: 'airport', ring: 'Outer', label: 'Airport' },
    tax: { kind: 'tax', ring: 'Middle', label: 'Tax Office' },
    university: { kind: 'university', ring: 'Middle', label: 'University' },
    casino: { kind: 'casino', ring: 'Middle', label: 'Casino' },
    airportM: { kind: 'airport', ring: 'Middle', label: 'Airport' },
    stock: { kind: 'stock', ring: 'Center', label: 'Stock Exchange' },
    court: { kind: 'court', ring: 'Center', label: 'Court' },
    cityhospital: { kind: 'cityhospital', ring: 'Center', label: 'City Hospital' },
    airportC: { kind: 'airport', ring: 'Center', label: 'Airport' },
};

function buildTiles(): Tile[] {
    const tiles: Tile[] = [];
    const push = (kind: TileKind, ring: Ring, label: string, stateId?: number) =>
        tiles.push({ id: tiles.length, kind, ring, label, stateId });

    // Outer ring: Start, 20 states interleaved with Bank, Airport, 1 Foryn, 1 Zephyr.
    const outer = STATES.filter(s => s.ring === 'Outer');
    push('start', 'Outer', 'START');
    outer.forEach((s, i) => {
        push('state', 'Outer', s.name, s.id);
        if (i === 4) push('foryn', 'Outer', 'Foryn');
        if (i === 8) push('bank', 'Outer', 'Bank');
        if (i === 12) push('zephyr', 'Outer', 'Zephyr');
        if (i === 16) push('airport', 'Outer', 'Airport');
    });
    // Middle ring: 30 states + Tax, University, Casino, Airport, 2 Foryn, 2 Zephyr.
    const middle = STATES.filter(s => s.ring === 'Middle');
    middle.forEach((s, i) => {
        push('state', 'Middle', s.name, s.id);
        if (i === 4) push('foryn', 'Middle', 'Foryn');
        if (i === 9) push('tax', 'Middle', 'Tax Office');
        if (i === 14) push('university', 'Middle', 'University');
        if (i === 18) push('zephyr', 'Middle', 'Zephyr');
        if (i === 22) push('casino', 'Middle', 'Casino');
        if (i === 25) push('airport', 'Middle', 'Airport');
        if (i === 27) push('foryn', 'Middle', 'Foryn');
        if (i === 29) push('zephyr', 'Middle', 'Zephyr');
    });
    // Center ring: 10 states + Stock Exchange, Court, City Hospital, Airport, 1 Foryn, 1 Zephyr.
    const center = STATES.filter(s => s.ring === 'Center');
    center.forEach((s, i) => {
        push('state', 'Center', s.name, s.id);
        if (i === 1) push('stock', 'Center', 'Stock Exchange');
        if (i === 3) push('foryn', 'Center', 'Foryn');
        if (i === 5) push('court', 'Center', 'Court');
        if (i === 6) push('cityhospital', 'Center', 'City Hospital');
        if (i === 8) push('airport', 'Center', 'Airport');
        if (i === 9) push('zephyr', 'Center', 'Zephyr');
    });
    return tiles;
}
export const TILES: Tile[] = buildTiles();
export const START_TILE = 0;

// ---------- Buildings ----------
export interface BuildLevel { cost: number; earn: number } // earn: rent bonus / daily income (meaning per type)
export type BuildingName = 'house' | 'hotel' | 'factory' | 'hospital' | 'stadium';
export const BUILDINGS: Record<BuildingName, { note: string; ring: Record<Ring, BuildLevel[]> }> = {
    house: {
        note: 'Adds rent on top of the state rent. Needs the full country.',
        ring: {
            Outer: [{ cost: 1500, earn: 250 }, { cost: 2000, earn: 600 }, { cost: 3000, earn: 1200 }],
            Middle: [{ cost: 4000, earn: 600 }, { cost: 5000, earn: 1400 }, { cost: 8000, earn: 2800 }],
            Center: [{ cost: 12000, earn: 1800 }, { cost: 15000, earn: 4200 }, { cost: 24000, earn: 8400 }],
        },
    },
    hotel: {
        note: 'Replaces the house. Needs a level 3 house first. Heavy rent.',
        ring: {
            Outer: [{ cost: 5000, earn: 1500 }, { cost: 6000, earn: 3000 }, { cost: 9000, earn: 5500 }],
            Middle: [{ cost: 14000, earn: 4000 }, { cost: 17000, earn: 8000 }, { cost: 26000, earn: 15000 }],
            Center: [{ cost: 40000, earn: 12000 }, { cost: 50000, earn: 24000 }, { cost: 80000, earn: 45000 }],
        },
    },
    factory: {
        note: 'Pays its owner every day, rain or shine.',
        ring: {
            Outer: [{ cost: 3000, earn: 300 }, { cost: 3500, earn: 700 }, { cost: 5000, earn: 1300 }],
            Middle: [{ cost: 8000, earn: 800 }, { cost: 9000, earn: 1800 }, { cost: 14000, earn: 3400 }],
            Center: [{ cost: 24000, earn: 2400 }, { cost: 28000, earn: 5400 }, { cost: 45000, earn: 10000 }],
        },
    },
    hospital: {
        note: 'Players treated here pay the owner. Also pays a daily grant.',
        ring: {
            Outer: [{ cost: 4000, earn: 200 }, { cost: 4000, earn: 450 }, { cost: 6000, earn: 800 }],
            Middle: [{ cost: 10000, earn: 500 }, { cost: 10000, earn: 1100 }, { cost: 16000, earn: 2000 }],
            Center: [{ cost: 30000, earn: 1500 }, { cost: 30000, earn: 3300 }, { cost: 50000, earn: 6000 }],
        },
    },
    stadium: {
        note: 'Small daily income. Big payout on Zephyr festival or tourism cards.',
        ring: {
            Outer: [{ cost: 6000, earn: 200 }, { cost: 7000, earn: 450 }, { cost: 10000, earn: 800 }],
            Middle: [{ cost: 16000, earn: 500 }, { cost: 18000, earn: 1100 }, { cost: 28000, earn: 2000 }],
            Center: [{ cost: 50000, earn: 1500 }, { cost: 60000, earn: 3300 }, { cost: 100000, earn: 6000 }],
        },
    },
};
// Stadium event bonus per ring+level
export const STADIUM_EVENT: Record<Ring, number[]> = {
    Outer: [2000, 5000, 10000],
    Middle: [6000, 14000, 28000],
    Center: [20000, 45000, 90000],
};
// Hospital heal caps by level
export const HOSPITAL_HEAL_CAP = [60, 85, 100];

// ---------- Careers ----------
export interface JobDef { name: string; pay: [number, number, number] }
export const STARTER_JOBS: JobDef[] = [
    { name: 'Delivery guy', pay: [500, 650, 850] },
    { name: 'Waiter', pay: [650, 850, 1100] },
    { name: 'Clerk', pay: [800, 1050, 1400] },
];
export const RANK_NAMES: Record<string, string[]> = {
    'Delivery guy': ['Rider', 'Fleet lead', 'Logistics manager'],
    Waiter: ['Waiter', 'Head waiter', 'Restaurant manager'],
    Clerk: ['Clerk', 'Senior clerk', 'Office manager'],
};
export interface DegreeDef { name: string; price: number; studyTurns: number; jobs: JobDef[] }
export const DEGREES: DegreeDef[] = [
    { name: 'Arts', price: 8000, studyTurns: 1, jobs: [{ name: 'Artist', pay: [1200, 1800, 2600] }, { name: 'Designer', pay: [1500, 2100, 2900] }] },
    { name: 'Engineering', price: 12000, studyTurns: 2, jobs: [{ name: 'Engineer', pay: [1800, 2400, 3200] }, { name: 'Architect', pay: [2200, 3000, 4000] }] },
    { name: 'Pilot license', price: 15000, studyTurns: 2, jobs: [{ name: 'Pilot', pay: [2200, 3000, 4000] }] },
    { name: 'Law', price: 18000, studyTurns: 2, jobs: [{ name: 'Lawyer', pay: [2200, 3200, 4500] }] },
    { name: 'MBA', price: 20000, studyTurns: 2, jobs: [{ name: 'Banker', pay: [2500, 3500, 5000] }, { name: 'Businessman', pay: [2000, 4000, 6000] }] },
    { name: 'MBBS', price: 30000, studyTurns: 3, jobs: [{ name: 'Doctor', pay: [2500, 4500, 7500] }] },
];
export const ALL_JOBS: JobDef[] = [...STARTER_JOBS, ...DEGREES.flatMap(d => d.jobs)];
export const PROMOTION_DAYS = 5;

// ---------- Economy constants ----------
export const STARTING_CASH = 50000;
export const LIVING_COST = 200;
export const BANK_INTEREST = 0.01; // per day
export const LOAN_INTEREST = 0.03; // per day
export const LOAN_MAX_NETWORTH_FRAC = 0.5;
export const LOAN_MIN = 2000;
export const LOAN_SEIZE_FRAC = 0.8;
export const LOAN_MISSED_DAYS_LIMIT = 3;
export const HEALTH_START = 100;
export const HEALTH_DRAIN = 4; // per day, only once a hospital exists
export const CHECKUP_COST = 800;
export const CHECKUP_HEAL = 30;
export const TREATMENT_COST = 2000;
export const SURGERY_COST = 6000;
export const COLLAPSE_MISSED_TURNS = 4;
export const COLLAPSE_BILL = 3000;
export const COLLAPSE_WAKE_HEALTH = 40;
export const TAX_RATE = 0.08;
export const TAX_MAX = 25000;
export const LAWYER_FEE = 1000;
export const COURT_WIN_COMPENSATION = 500;
export const BAIL_MIN = 1000;
export const JAIL_TURNS = 3;
export const COURT_CASES: { label: string; fine: number }[] = [
    { label: 'Speeding', fine: 500 },
    { label: 'Public nuisance', fine: 1500 },
    { label: 'Tax evasion', fine: 5000 },
    { label: 'Fraud', fine: 8000 },
];
export const CASINO_MIN_BET = 500;
export const CASINO_MAX_BET = 10000;
export const AIRPORT_FEES: Record<Ring, number> = { Outer: 500, Middle: 1500, Center: 4000 };
export const INSURANCE: Record<string, { name: string; perDay: number }> = {
    health: { name: 'Health Cover', perDay: 100 },
    asset: { name: 'Asset Cover', perDay: 150 },
    total: { name: 'Total Cover', perDay: 220 },
};

// ---------- Cards ----------
export interface CardDef { name: string; tag: string; effect: string }
export const FORYN: CardDef[] = [
    { tag: 'Jackpot', name: 'Golden Ticket', effect: 'Collect 10,000 from the bank.' },
    { tag: 'Jackpot', name: 'Lottery Rollover', effect: 'You hit the big one. Collect 20,000.' },
    { tag: 'Jackpot', name: 'Viral Moment', effect: 'Your clip blows up. Collect 6,000.' },
    { tag: 'Jackpot', name: 'Long-Lost Uncle', effect: 'A stranger leaves you a briefcase. Collect 8,000.' },
    { tag: 'Jackpot', name: 'Treasure Map', effect: 'Roll one die. Collect 2,000 per pip (2,000 to 12,000).' },
    { tag: 'Fine', name: 'Parking Frenzy', effect: 'Pay 500 to the bank.' },
    { tag: 'Fine', name: 'Noise Complaint', effect: 'Pay 1,200 to the bank.' },
    { tag: 'Fine', name: 'Speed Trap', effect: 'Pay 2,000 to the bank.' },
    { tag: 'Fine', name: 'Littering Lord', effect: 'Pay 800 to the bank.' },
    { tag: 'Deal', name: 'Bulk Discount', effect: 'Your next state purchase costs 25% less. One use, keep this card until used.' },
    { tag: 'Deal', name: 'Flash Sale', effect: 'Your next building costs 50% less. One use, keep this card until used.' },
    { tag: 'Deal', name: 'Partner Offer', effect: 'Pick one player. You both collect 3,000 from the bank.' },
    { tag: 'Deal', name: 'Rent Contract', effect: 'Your highest-rent state earns +50% rent the next 2 times someone pays you for it.' },
    { tag: 'Deal', name: 'Bank Bonus', effect: 'Your bank deposit interest is doubled on your next lap.' },
    { tag: 'Cash steal', name: 'Pickpocket', effect: 'Lose 10% of your cash in hand (max 5,000).' },
    { tag: 'Cash steal', name: 'Cyber Heist', effect: 'Lose 15% of your bank balance (max 10,000). Asset Cover pays it back.' },
    { tag: 'Cash steal', name: 'Con Artist', effect: 'A smooth talker takes 3,000 cash. If you hold less, he takes all of it.' },
    { tag: 'Cash steal', name: 'Lost Wallet', effect: 'Lose 2,500 cash. Asset Cover pays it back.' },
    { tag: 'Free upgrade', name: "Builder's Gift", effect: 'Upgrade one building you own by 1 level for free (max level 3).' },
    { tag: 'Free upgrade', name: 'Free House', effect: 'Build a house for free on any state you can build on.' },
    { tag: 'Free upgrade', name: 'Promotion Letter', effect: 'Your boss loves you. Move up 1 career rank right now.' },
    { tag: 'Free upgrade', name: 'Scholarship', effect: 'Your next degree costs 50% less. One use, keep this card until used.' },
    { tag: 'Layoff', name: 'Company Downsizing', effect: 'You lose your job. Take any open job you qualify for on your next turn. No pay until you do.' },
    { tag: 'Layoff', name: 'Boss Says Bye', effect: 'You lose your job. Collect 1,000 severance. Take any open job you qualify for.' },
    { tag: 'Layoff', name: 'Startup Shutdown', effect: 'You lose your job. Collect 3,000 severance. Take any open job you qualify for.' },
    { tag: 'Medical', name: 'Food Poisoning', effect: 'Health -20. A hospital checkup costs 800.' },
    { tag: 'Medical', name: 'Sprained Ankle', effect: 'Health -15 and pay a 1,500 bill. Health Cover pays 70% of the bill.' },
    { tag: 'Medical', name: 'Flu Season', effect: 'Health -25.' },
    { tag: 'Medical', name: 'Emergency Surgery', effect: 'Health -40. Go to a hospital (1 turn). Surgery costs 6,000 (Health Cover pays 70%).' },
    { tag: 'Medical', name: 'Free Health Camp', effect: 'A free camp checks you over. Health +30, no charge.' },
    { tag: 'Tax audit', name: 'Surprise Audit', effect: 'Pay 10% of your cash plus bank balance (max 15,000).' },
    { tag: 'Tax audit', name: 'Clean Books', effect: 'The auditors find you overpaid. Collect a 2,000 refund.' },
    { tag: 'Tax audit', name: 'Missing Paperwork', effect: 'Pay a 4,000 penalty.' },
    { tag: 'Lucky travel', name: 'Free Flight', effect: 'Fly to any state for free. No airport fee, no lost turn.' },
    { tag: 'Lucky travel', name: 'Upgraded Seat', effect: 'Your next airport trip is free. One use, keep this card until used.' },
    { tag: 'Lucky travel', name: 'Tailwind', effect: 'Advance to the next unowned state. You may buy it for 20% less.' },
    { tag: 'Lucky travel', name: 'Beach Teleport', effect: 'Move to any Outer ring state. If it is owned, pay no rent this time.' },
    { tag: 'Perk', name: 'Holiday Pass', effect: 'No daily living cost on your next lap.' },
    { tag: 'Perk', name: 'Payday Surprise', effect: 'Collect 3 days of your salary (nothing if unemployed).' },
    { tag: 'Perk', name: 'Charity Day', effect: 'Pay 1,000. The next fine you owe is cancelled. One use, keep this card until used.' },
];
export const ZEPHYR: CardDef[] = [
    { tag: 'Money', name: 'Market Crash', effect: 'Every player loses 10% of their bank balance. All rents are 25% lower for 1 day.' },
    { tag: 'Money', name: 'Market Boom', effect: 'Every player gains 5% of their bank balance (max 5,000). Factory income is doubled for 1 day.' },
    { tag: 'Money', name: 'Tax Season', effect: 'Every player pays 5% of their cash in hand (min 500, max 10,000).' },
    { tag: 'Rent', name: 'Rent Freeze', effect: 'No rent is paid by anyone for 1 day.' },
    { tag: 'Money', name: 'Inflation Spike', effect: 'Daily living cost is +50% and all building costs are +20% for 2 days.' },
    { tag: 'Boom', name: 'Festival Bonus', effect: 'Every player collects 1,500. Every stadium pays its owner its event bonus.' },
    { tag: 'Bust', name: 'Recession', effect: 'All salaries are 20% lower for 2 days. Loan interest is +1% for 2 days.' },
    { tag: 'Bust', name: 'General Strike', effect: 'Nobody earns salary for 1 day. Factories pay nothing for 1 day.' },
    { tag: 'Health', name: 'Epidemic', effect: 'Every player loses 20 health. Hospital treatment fees are doubled for 2 days (owners keep the extra).' },
    { tag: 'Boom', name: 'Tourism Wave', effect: 'All rents are +50% for 1 day. Airport trips are free for 1 day.' },
    { tag: 'Boom', name: 'Housing Boom', effect: 'House and hotel rents are +25% for 1 day.' },
    { tag: 'Bank', name: 'Bank Holiday', effect: 'No interest is paid or charged on deposits and loans for 1 day.' },
    { tag: 'Bust', name: 'Fuel Crisis', effect: 'Airport fees are doubled for 2 days.' },
    { tag: 'Boom', name: 'Education Drive', effect: 'All degree prices are 25% lower for 2 days.' },
    { tag: 'Bust', name: 'Storm Season', effect: 'Every player pays 500 per building they own. Asset Cover players pay nothing.' },
];

// ---------- Stocks ----------
export interface StockDef { symbol: string; name: string; base: number; vol: number }
export const STOCKS: StockDef[] = [
    { symbol: 'VXM', name: 'Vexmar Mining', base: 120, vol: 0.08 },
    { symbol: 'QRF', name: 'Qorun Freight', base: 90, vol: 0.07 },
    { symbol: 'ULF', name: 'Ulmara Foods', base: 150, vol: 0.05 },
    { symbol: 'NVA', name: 'Navax Aerospace', base: 420, vol: 0.10 },
    { symbol: 'ZVC', name: 'Zaivion Capital', base: 650, vol: 0.09 },
    { symbol: 'ARP', name: 'Auralith Pharma', base: 880, vol: 0.12 },
];

export const PLAYER_COLORS = ['#f0c040', '#4a90d9', '#e05656', '#7bc24a'];

export const fmt = (x: number) => Math.round(x).toLocaleString('en-US');
