// Concept C: "Atlas" - a stylized world map. Each country is a landmass
// holding its five state chips; a dashed trade route links every tile in
// play order. Specials are landmark pins; the hub is a compass rose.
import React, { useMemo } from 'react';
import type { GameState } from '../../engine/types';
import { STATES, COUNTRIES, TILES } from '../../engine/data';
import { KIND_ICON, KIND_LABEL, DiceFace, Tokens, ownerOfTile, MovingInfo } from './common';

interface Box { x: number; y: number; w: number; h: number; layout: 'h' | 'm' | 'v' }

const BOXES: Record<string, Box> = {
    // Outer ring countries
    Vexmar: { x: 60, y: 70, w: 340, h: 170, layout: 'h' },
    Qorun: { x: 800, y: 70, w: 340, h: 170, layout: 'h' },
    Drazek: { x: 800, y: 960, w: 340, h: 170, layout: 'h' },
    Skelva: { x: 60, y: 960, w: 340, h: 170, layout: 'h' },
    // Middle ring countries
    Ulmara: { x: 430, y: 60, w: 280, h: 160, layout: 'm' },
    Thesyn: { x: 870, y: 400, w: 280, h: 170, layout: 'm' },
    Obrax: { x: 430, y: 1000, w: 280, h: 150, layout: 'm' },
    Melyndra: { x: 50, y: 400, w: 280, h: 170, layout: 'm' },
    Cyphros: { x: 430, y: 250, w: 280, h: 150, layout: 'm' },
    Navax: { x: 430, y: 830, w: 280, h: 150, layout: 'm' },
    // Center ring countries
    Zaivion: { x: 420, y: 440, w: 130, h: 350, layout: 'v' },
    Auralith: { x: 650, y: 440, w: 130, h: 350, layout: 'v' },
};

function chipCenter(box: Box, k: number): { x: number; y: number; w: number; h: number } {
    if (box.layout === 'h') {
        const row = k < 3 ? 0 : 1;
        const col = k < 3 ? k : k - 3;
        const xs = row === 0 ? [60, 170, 280] : [115, 225];
        return { x: box.x + xs[col], y: box.y + (row === 0 ? 90 : 138), w: 96, h: 40 };
    }
    if (box.layout === 'm') {
        const row = k < 3 ? 0 : 1;
        const col = k < 3 ? k : k - 3;
        const xs = row === 0 ? [52, 142, 232] : [97, 187];
        return { x: box.x + xs[col], y: box.y + (row === 0 ? 90 : 136), w: 84, h: 40 };
    }
    return { x: box.x + 65, y: box.y + 70 + k * 62, w: 110, h: 54 };
}

// pin positions by tile id (all non-state tiles)
const PIN_POS: Record<number, { x: number; y: number }> = {
    0: { x: 790, y: 700 },      // start
    6: { x: 34, y: 155 },       // foryn (left margin)
    11: { x: 600, y: 40 },      // bank (top margin)
    16: { x: 600, y: 1160 },    // zephyr (bottom margin)
    21: { x: 1166, y: 300 },    // airport (right margin)
    30: { x: 752, y: 140 },     // foryn
    36: { x: 1000, y: 320 },    // tax
    42: { x: 835, y: 330 },     // university
    47: { x: 835, y: 850 },     // zephyr
    52: { x: 755, y: 1075 },    // casino
    56: { x: 1166, y: 480 },    // airport
    59: { x: 375, y: 330 },     // foryn
    62: { x: 110, y: 330 },     // zephyr
    65: { x: 600, y: 505 },     // stock
    68: { x: 600, y: 620 },     // foryn
    71: { x: 600, y: 735 },     // court
    73: { x: 210, y: 690 },     // cityhospital
    76: { x: 210, y: 830 },     // airport
    78: { x: 375, y: 890 },     // zephyr
};

export function BoardAtlas({ s, moving, onTile }: { s: GameState; moving?: MovingInfo | null; onTile?: (tileId: number) => void }) {
    const pos = useMemo(() => {
        const m: Record<number, { x: number; y: number }> = {};
        TILES.forEach(t => {
            if (t.kind === 'state') {
                const st = STATES[t.stateId!];
                const box = BOXES[st.country];
                const k = COUNTRIES.find(c => c.name === st.country)!.states.indexOf(st.name);
                m[t.id] = chipCenter(box, k);
            } else {
                m[t.id] = PIN_POS[t.id] || { x: 600, y: 600 };
            }
        });
        return m;
    }, []);

    const route = useMemo(() => TILES.map(t => `${pos[t.id].x},${pos[t.id].y}`).join(' '), [pos]);

    return (
        <svg viewBox="0 0 1200 1200" className="board-svg board-atlas">
            <defs>
                <radialGradient id="atl-sea" cx="50%" cy="45%" r="75%">
                    <stop offset="0%" stopColor="#1e4d5c" />
                    <stop offset="60%" stopColor="#143743" />
                    <stop offset="100%" stopColor="#0b232c" />
                </radialGradient>
                <linearGradient id="atl-chip" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f3e9d2" />
                    <stop offset="100%" stopColor="#e2d3b3" />
                </linearGradient>
            </defs>
            <rect width="1200" height="1200" fill="url(#atl-sea)" />
            {[200, 400, 600, 800, 1000].map(y => (
                <line key={`y${y}`} x1={0} y1={y} x2={1200} y2={y} stroke="#ffffff" strokeOpacity={0.05} strokeDasharray="2 8" />
            ))}
            {[200, 400, 600, 800, 1000].map(x => (
                <line key={`x${x}`} x1={x} y1={0} x2={x} y2={1200} stroke="#ffffff" strokeOpacity={0.05} strokeDasharray="2 8" />
            ))}

            <polyline points={route} fill="none" stroke="#f0c46c" strokeOpacity={0.4} strokeWidth={3}
                strokeDasharray="1 10" strokeLinecap="round" strokeLinejoin="round" />

            {COUNTRIES.map(c => {
                const box = BOXES[c.name];
                return (
                    <g key={c.name}>
                        <rect x={box.x - 10} y={box.y - 8} width={box.w + 20} height={box.h + 16} rx={box.layout === 'v' ? 60 : 34}
                            fill={c.color} opacity={0.16} />
                        <rect x={box.x - 10} y={box.y - 8} width={box.w + 20} height={box.h + 16} rx={box.layout === 'v' ? 60 : 34}
                            fill="none" stroke={c.color} strokeOpacity={0.7} strokeWidth={2} />
                        <text x={box.x + box.w / 2} y={box.y + 27} textAnchor="middle" className="atl-country">{c.name}</text>
                        {c.states.map((sname, k) => {
                            const st = STATES.find(x => x.name === sname)!;
                            const tile = TILES.find(t => t.stateId === st.id)!;
                            const cc = chipCenter(box, k);
                            const owner = ownerOfTile(s, st.id);
                            const b = owner ? owner.buildings[st.id] : undefined;
                            return (
                                <g key={st.id} transform={`translate(${cc.x},${cc.y})`} className={`atl-chip${moving && moving.tile === tile.id ? ' tile-moving' : ''}`} onClick={() => onTile?.(tile.id)}>
                                    <rect x={-cc.w / 2 + 2} y={-cc.h / 2 + 3} width={cc.w} height={cc.h} rx={9} fill="#000" opacity={0.35} />
                                    <rect x={-cc.w / 2} y={-cc.h / 2} width={cc.w} height={cc.h} rx={9} fill="url(#atl-chip)" stroke={c.color} strokeWidth={1.6} />
                                    {owner && <rect x={-cc.w / 2} y={-cc.h / 2} width={cc.w} height={6} rx={3} fill={owner.color} />}
                                    <text y={-1} textAnchor="middle" className={box.layout === 'v' ? 'atl-name' : 'atl-name-sm'}>{st.name}</text>
                                    <text y={cc.h / 2 - 7} textAnchor="middle" className="atl-price">{st.price.toLocaleString('en-US')}</text>
                                    {b?.rent && <text x={-cc.w / 2 + 6} y={-cc.h / 2 + 16} className="atl-b">{b.rent.type === 'house' ? `H${b.rent.level}` : `HT${b.rent.level}`}</text>}
                                    {b?.special && <text x={cc.w / 2 - 6} y={-cc.h / 2 + 16} textAnchor="end" className="atl-b">
                                        {b.special.type === 'factory' ? `F${b.special.level}` : b.special.type === 'hospital' ? `+${b.special.level}` : `S${b.special.level}`}</text>}
                                    <title>{st.name}, {st.country} ({st.ring}) - {st.price.toLocaleString('en-US')}, rent {st.rent.toLocaleString('en-US')}</title>
                                    <Tokens s={s} tileId={tile.id} x={-cc.w / 2 + 14} y={-cc.h / 2 + 13} layout="grid" moving={moving} />
                                </g>
                            );
                        })}
                    </g>
                );
            })}

            {TILES.filter(t => t.kind !== 'state').map(t => {
                const p = pos[t.id];
                const margin = p.x < 60 || p.x > 1140 || p.y < 60 || p.y > 1140;
                const r = t.kind === 'start' ? 42 : margin ? 26 : 34;
                return (
                    <g key={t.id} transform={`translate(${p.x},${p.y})`} className={`atl-pin${moving && moving.tile === t.id ? ' tile-moving' : ''}`} onClick={() => onTile?.(t.id)}>
                        <circle r={r} fill="#0b232c" stroke="#f0c46c" strokeWidth={2.2} />
                        <circle r={r - 7} fill="none" stroke="#f0c46c" strokeOpacity={0.4} strokeDasharray="3 5" />
                        <text y={4} textAnchor="middle" className={margin ? 'atl-icon-sm' : 'atl-icon'}>{KIND_ICON[t.kind]}</text>
                        {!margin && <text y={t.kind === 'start' ? 58 : 50} textAnchor="middle" className="atl-plabel">{KIND_LABEL[t.kind]}</text>}
                        <title>{t.label}</title>
                        <Tokens s={s} tileId={t.id} x={-8} y={-r - 7} moving={moving} />
                    </g>
                );
            })}

            <g transform="translate(980,800)">
                <circle r={92} fill="#0b232c" stroke="#f0c46c" strokeWidth={2.4} />
                <circle r={82} fill="none" stroke="#f0c46c" strokeOpacity={0.35} strokeDasharray="4 6" />
                {[0, 45, 90, 135, 180, 225, 270, 315].map(a => (
                    <line key={a} x1={0} y1={-78} x2={0} y2={-70} stroke="#f0c46c" strokeOpacity={0.5}
                        transform={`rotate(${a})`} strokeWidth={2} />
                ))}
                <text y={-44} textAnchor="middle" className="atl-title">NEXORO</text>
                <text y={-26} textAnchor="middle" className="atl-day">Day {s.day} · Turn {s.turnNumber}</text>
                {s.dice ? (
                    <g transform="translate(0,10)">
                        <DiceFace v={s.dice[0]} x={-40} y={-17} size={34} />
                        <DiceFace v={s.dice[1]} x={6} y={-17} size={34} />
                    </g>
                ) : (
                    <text y={18} textAnchor="middle" className="atl-day">roll to play</text>
                )}
                <text y={48} textAnchor="middle" className="atl-decks">Foryn {s.forynDeck.length} · Zephyr {s.zephyrDeck.length}</text>
                {s.worldEffects.length > 0 && (
                    <text y={68} textAnchor="middle" className="atl-effects">
                        {s.worldEffects.map(e => `${e.type} (${e.daysLeft}d)`).join(' · ')}
                    </text>
                )}
            </g>
        </svg>
    );
}
