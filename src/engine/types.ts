// NEXORO engine types. Everything here must stay JSON-serializable (saves are snapshots).

export type Ring = 'Outer' | 'Middle' | 'Center';
export type ThemeId = 'imperial' | 'orbit' | 'atlas';
export type GameMode = 'classic' | 'continuous';
export type AiLevel = 'easy' | 'medium' | 'hard';
export type InsuranceKind = 'none' | 'health' | 'asset' | 'total';

export type TileKind =
    | 'start' | 'state' | 'foryn' | 'zephyr' | 'bank' | 'tax' | 'university'
    | 'casino' | 'airport' | 'stock' | 'court' | 'cityhospital';

export interface Tile {
    id: number;
    kind: TileKind;
    ring: Ring;
    stateId?: number; // when kind === 'state'
    label: string;
}

export type RentBuildingType = 'house' | 'hotel';
export type SpecialBuildingType = 'factory' | 'hospital' | 'stadium';

export interface RentSlot { type: RentBuildingType; level: number; paid: number }
export interface SpecialSlot { type: SpecialBuildingType; level: number; paid: number; feeMult?: number }
export interface StateBuildings { rent?: RentSlot; special?: SpecialSlot }

export interface JobState { name: string; rank: number } // rank 1..3

export interface CourtCase {
    label: string;
    fine: number;
    source: string; // card name or 'Court'
}

export interface LogEntry { day: number; text: string; kind: 'info' | 'money' | 'card' | 'bad' | 'good' }

export interface Player {
    id: number;
    name: string;
    isAI: boolean;
    aiLevel?: AiLevel;
    color: string;
    position: number; // tile index on the path
    laps: number;
    cash: number;
    bank: number;
    loan: number;
    loanMissedDays: number; // consecutive days interest pushed the loan up while cash < 0
    job: JobState | null;
    daysOnJob: number;
    degrees: string[];
    health: number;
    states: number[]; // state ids owned
    buildings: Record<number, StateBuildings>; // stateId -> slots
    stocks: Record<string, number>; // symbol -> shares
    insurance: InsuranceKind;
    heldCards: string[]; // kept one-use Foryn cards (by card name)
    rentContractLeft: number; // Rent Contract: remaining boosted rent collections
    bankBonusNext: boolean; // Bank Bonus held
    holidayPassNext: boolean; // Holiday Pass held
    missedTurns: number;
    missReason: string;
    inJail: boolean;
    jailTurnsLeft: number;
    pendingCase: CourtCase | null;
    pendingLayoff: boolean; // must pick a new job at turn start
    severancePending: number;
    totalEarned: number; // gross money earned, for profile stats
    peakNetWorth: number;
    eliminated: boolean;
    isGuest: boolean;
}

export interface StockState { price: number; history: number[] }

export interface WorldEffect { type: string; daysLeft: number }

export type PendingKind =
    | { kind: 'draw'; deck: 'foryn' | 'zephyr' }
    | { kind: 'result'; title: string; lines: string[]; deck?: 'foryn' | 'zephyr'; cardIndex?: number }
    | { kind: 'buyState'; stateId: number; discountPct?: number }
    | { kind: 'court' } // resolves player.pendingCase
    | { kind: 'casino' }
    | { kind: 'airport' }
    | { kind: 'bank' }
    | { kind: 'university' }
    | { kind: 'stock' }
    | { kind: 'hospital'; stateId: number | null } // null = city hospital
    | { kind: 'build'; stateId: number }
    | { kind: 'pickJob' }
    | { kind: 'pickPlayer'; purpose: 'partnerOffer'; amount: number }
    | { kind: 'upgradePick' } // Builder's Gift
    | { kind: 'freeHouse' } // Free House card
    | { kind: 'teleportPick'; mode: 'freeFlight' | 'beach' } // choose a state to move to
    | { kind: 'jail' } // choose bail or serve
    | { kind: 'tradeOffer'; from: number; offer: TradePayload } // shown to the receiving player
    | { kind: 'none'; lines: string[] }; // generic "things happened", continue

export interface TradePayload {
    giveCash: number;
    giveStates: number[];
    giveStocks: Record<string, number>;
    wantCash: number;
    wantStates: number[];
    wantStocks: Record<string, number>;
}

export type Action =
    | { type: 'roll' }
    | { type: 'endTurn' }
    | { type: 'draw' }
    | { type: 'continue' } // close result/none pendings
    | { type: 'buy'; yes: boolean }
    | { type: 'court'; choice: 'pay' | 'fight' | 'refuse' }
    | { type: 'casinoBet'; amount: number }
    | { type: 'casinoSkip' }
    | { type: 'fly'; destRing: Ring }
    | { type: 'flySkip' }
    | { type: 'bank'; op: 'deposit' | 'withdraw' | 'loan' | 'repay'; amount: number }
    | { type: 'insurance'; kind: InsuranceKind }
    | { type: 'bankDone' }
    | { type: 'degree'; name: string }
    | { type: 'degreeSkip' }
    | { type: 'stock'; op: 'buy' | 'sell'; symbol: string; qty: number }
    | { type: 'stockDone' }
    | { type: 'hospital'; treatment: 'checkup' | 'full' | 'surgery' | 'leave' }
    | { type: 'hospitalTravel' } // panel action: spend the turn travelling to heal
    | { type: 'build'; stateId: number; building: string } // 'house'|'hotel'|'factory'|'hospital'|'stadium'|'upgradeRent'|'upgradeSpecial'|'skip'|fee:0.5 etc
    | { type: 'setFee'; stateId: number; mult: number }
    | { type: 'pickJob'; jobName: string }
    | { type: 'pickPlayer'; playerId: number }
    | { type: 'upgradePick'; stateId: number; slot: 'rent' | 'special' }
    | { type: 'freeHouse'; stateId: number }
    | { type: 'teleport'; stateId: number }
    | { type: 'jail'; choice: 'bail' | 'serve' }
    | { type: 'trade'; to: number; offer: TradePayload }
    | { type: 'tradeAnswer'; accept: boolean };

export type Phase = 'awaitRoll' | 'resolving' | 'awaitEndTurn' | 'gameOver';

export interface GameSettings {
    mode: GameMode;
    target: number; // classic net-worth target
    theme: ThemeId;
    guestGame: boolean;
    startingCash: number;
}

export interface GameState {
    version: 1;
    gameId: string;
    createdAt: number;
    settings: GameSettings;
    players: Player[];
    currentPlayer: number;
    turnNumber: number;
    day: number; // 1 + min laps across players
    stateOwners: (number | null)[]; // stateId -> playerId
    dice: [number, number] | null;
    lastRollWasDouble6: boolean;
    forynDeck: number[]; // card indices, draw from end
    zephyrDeck: number[];
    stocks: Record<string, StockState>;
    worldEffects: WorldEffect[];
    hospitalBuilt: boolean; // health drain starts once any hospital exists
    phase: Phase;
    pending: PendingKind | null;
    log: LogEntry[];
    winner: number | null;
    rngSeed: number;
    rngCalls: number;
    lastAutosave: number;
}

export interface SaveMeta {
    id: string;
    name: string;
    savedAt: number;
    day: number;
    mode: GameMode;
    theme: ThemeId;
    players: string;
}

export interface Profile {
    name: string;
    gamesPlayed: number;
    wins: number;
    biggestEmpire: number; // peak net worth ever
    totalEarned: number;
    createdAt: number;
}
