// Storage layer. The game talks ONLY to this interface, so a Firebase provider
// can replace LocalProvider later with zero gameplay changes:
// implement StorageProvider against Firestore (saves + profiles collections),
// pass it to <StorageContext> once Jay hands over the config. Done.
import type { GameState, Profile, SaveMeta } from '../engine/types';

export interface StorageProvider {
    listSaves(): Promise<SaveMeta[]>;
    save(state: GameState, name?: string): Promise<SaveMeta>;
    load(id: string): Promise<GameState | null>;
    remove(id: string): Promise<void>;
    listProfiles(): Promise<Profile[]>;
    upsertProfile(p: Profile): Promise<void>;
}

const MAX_SAVES = 3;
const SAVES_KEY = 'nexoro:saves';
const PROFILES_KEY = 'nexoro:profiles';

interface SaveRecord { meta: SaveMeta; state: GameState }

function readSaves(): SaveRecord[] {
    try {
        return JSON.parse(localStorage.getItem(SAVES_KEY) ?? '[]');
    } catch { return []; }
}
function writeSaves(recs: SaveRecord[]) {
    localStorage.setItem(SAVES_KEY, JSON.stringify(recs));
}
function readProfiles(): Profile[] {
    try {
        return JSON.parse(localStorage.getItem(PROFILES_KEY) ?? '[]');
    } catch { return []; }
}

export class LocalProvider implements StorageProvider {
    async listSaves(): Promise<SaveMeta[]> {
        return readSaves().map(r => r.meta).sort((a, b) => b.savedAt - a.savedAt);
    }
    async save(state: GameState, name?: string): Promise<SaveMeta> {
        const recs = readSaves();
        const meta: SaveMeta = {
            id: 'save-' + Date.now().toString(36),
            name: name ?? `Day ${state.day} - ${state.players.map(p => p.name).join(', ')}`,
            savedAt: Date.now(),
            day: state.day,
            mode: state.settings.mode,
            theme: state.settings.theme,
            players: state.players.map(p => p.name).join(', '),
        };
        recs.push({ meta, state: JSON.parse(JSON.stringify(state)) });
        recs.sort((a, b) => b.meta.savedAt - a.meta.savedAt);
        while (recs.length > MAX_SAVES) recs.pop(); // keep only the 3 latest
        writeSaves(recs);
        return meta;
    }
    async load(id: string): Promise<GameState | null> {
        return readSaves().find(r => r.meta.id === id)?.state ?? null;
    }
    async remove(id: string): Promise<void> {
        writeSaves(readSaves().filter(r => r.meta.id !== id));
    }
    async listProfiles(): Promise<Profile[]> {
        return readProfiles().sort((a, b) => b.wins - a.wins);
    }
    async upsertProfile(p: Profile): Promise<void> {
        const all = readProfiles();
        const i = all.findIndex(x => x.name.toLowerCase() === p.name.toLowerCase());
        if (i >= 0) all[i] = p; else all.push(p);
        localStorage.setItem(PROFILES_KEY, JSON.stringify(all));
    }
}

// Record game results into profiles (called on game over; skipped for guest games).
export async function recordGameResult(storage: StorageProvider, s: GameState) {
    if (s.settings.guestGame) return;
    for (const p of s.players) {
        if (p.isGuest || p.isAI) continue;
        const existing = (await storage.listProfiles()).find(x => x.name.toLowerCase() === p.name.toLowerCase());
        const prof: Profile = existing ?? { name: p.name, gamesPlayed: 0, wins: 0, biggestEmpire: 0, totalEarned: 0, createdAt: Date.now() };
        prof.gamesPlayed++;
        if (s.winner === p.id) prof.wins++;
        prof.biggestEmpire = Math.max(prof.biggestEmpire, Math.round(p.peakNetWorth));
        prof.totalEarned += Math.round(p.totalEarned);
        await storage.upsertProfile(prof);
    }
}

export const storage: StorageProvider = new LocalProvider();
