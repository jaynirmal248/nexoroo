// Concept B: "Orbit" - three concentric circular rings, tiles ride the
// circumference like stations on a transit map. Cosmic deep-space direction.
import React, { useMemo } from 'react';
import type { GameState, Ring } from '../../engine/types';
import { STATES, TILES } from '../../engine/data';
import { COUNTRY_COLOR, KIND_ICON, KIND_LABEL, DiceFace, Tokens, ownerOfTile, MovingInfo } from './common';

const CX = 600, CY = 600;
const RADIUS: Record<Ring, number> = { Outer: 500, Middle: 330, Center: 195 };

function orbitTileSize(ring: Ring): { w: number; h: number } {
    if (ring === 'Outer') return { w: 108, h: 72 };
    if (ring === 'Middle') return { w: 52, h: 58 };
    return { w: 68, h: 56 };
}

export function BoardOrbit({ s, moving, onTile }: { s: GameState; moving?: MovingInfo | null; onTile?: (tileId: number) => void }) {
    const groups = useMemo(() =>
        (['Outer', 'Middle', 'Center'] as Ring[]).map(r => ({ ring: r, tiles: TILES.filter(t => t.ring === r), r: RADIUS[r] })),
        []);

    // country arc spans for decorative bands
    const arcs = useMemo(() => {
        const out: { r: number; a0: number; a1: number; color: string }[] = [];
        groups.forEach(({ tiles, r }) => {
            let cur: string | null = null; let start = 0;
            const colorOf = (name: string) => COUNTRY_COLOR[name] || '#888';
            tiles.forEach((t, i) => {
                const key = t.kind === 'state' ? STATES[t.stateId!].country : null;
                if (key !== cur) {
                    if (cur) out.push({ r, a0: start, a1: i, color: colorOf(cur) });
                    cur = key; start = i;
                }
            });
            if (cur) out.push({ r, a0: start, a1: tiles.length, color: colorOf(cur) });
        });
        return out;
    }, [groups]);

    const pos: Record<number, { x: number; y: number; a: number }> = {};
    groups.forEach(({ tiles, r }) => {
        tiles.forEach((t, i) => {
            const a = (i / tiles.length) * Math.PI * 2 - Math.PI / 2;
            let deg = a * 180 / Math.PI + 90;
            // keep text upright: flip tiles on the left half of the circle
            if (deg > 90 && deg < 270) deg += 180;
            pos[t.id] = { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a), a: deg };
        });
    });

    const stars = useMemo(() => {
        const dots: React.ReactNode[] = [];
        let seed = 42;
        const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
        for (let i = 0; i < 130; i++) {
            dots.push(<circle key={i} cx={rnd() * 1200} cy={rnd() * 1200} r={rnd() * 1.4 + 0.4} fill="#cfe8ff" opacity={rnd() * 0.5 + 0.12} />);
        }
        return dots;
    }, []);

    return (
        <svg viewBox="0 0 1200 1200" className="board-svg board-orbit">
            <defs>
                <radialGradient id="orb-bg" cx="50%" cy="50%" r="70%">
                    <stop offset="0%" stopColor="#14203c" />
                    <stop offset="55%" stopColor="#0c1226" />
                    <stop offset="100%" stopColor="#05070f" />
                </radialGradient>
                <radialGradient id="orb-core" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#7df0ff" stopOpacity={0.5} />
                    <stop offset="60%" stopColor="#7df0ff" stopOpacity={0.12} />
                    <stop offset="100%" stopColor="#7df0ff" stopOpacity={0} />
                </radialGradient>
                <linearGradient id="orb-tile" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1c2c52" />
                    <stop offset="100%" stopColor="#101a36" />
                </linearGradient>
            </defs>
            <rect width="1200" height="1200" fill="url(#orb-bg)" />
            {stars}
            <circle cx={CX} cy={CY} r={560} fill="url(#orb-core)" />
            {[500, 330, 195].map((r, i) => (
                <circle key={i} cx={CX} cy={CY} r={r} fill="none" stroke="#7df0ff" strokeOpacity={0.15 - i * 0.04} strokeWidth={i === 0 ? 30 : 20} />
            ))}
            {arcs.map((a, i) => {
                const n = a.r === 500 ? 25 : a.r === 330 ? 38 : 16;
                const a0 = (a.a0 / n) * Math.PI * 2 - Math.PI / 2;
                const a1 = (a.a1 / n) * Math.PI * 2 - Math.PI / 2;
                const large = a1 - a0 > Math.PI ? 1 : 0;
                return (
                    <path key={i}
                        d={`M ${CX + a.r * Math.cos(a0)} ${CY + a.r * Math.sin(a0)} A ${a.r} ${a.r} 0 ${large} 1 ${CX + a.r * Math.cos(a1)} ${CY + a.r * Math.sin(a1)}`}
                        fill="none" stroke={a.color} strokeOpacity={0.26} strokeWidth={24} strokeLinecap="round" />
                );
            })}

            <g>
                <circle cx={CX} cy={CY} r={128} fill="#0a0f22" stroke="#7df0ff" strokeOpacity={0.5} strokeWidth={2} />
                <circle cx={CX} cy={CY} r={118} fill="none" stroke="#7df0ff" strokeOpacity={0.2} strokeDasharray="3 7" />
                <text x={CX} y={CY - 46} textAnchor="middle" className="orb-title">NEXORO</text>
                <text x={CX} y={CY - 22} textAnchor="middle" className="orb-sub">Day {s.day} · Turn {s.turnNumber}</text>
                {s.dice ? (
                    <g transform={`translate(${CX},${CY + 18})`}>
                        <DiceFace v={s.dice[0]} x={-44} y={-19} size={38} />
                        <DiceFace v={s.dice[1]} x={6} y={-19} size={38} />
                    </g>
                ) : (
                    <text x={CX} y={CY + 26} textAnchor="middle" className="orb-sub">roll to play</text>
                )}
                <text x={CX} y={CY + 66} textAnchor="middle" className="orb-decks">Foryn {s.forynDeck.length} · Zephyr {s.zephyrDeck.length}</text>
                {s.worldEffects.length > 0 && (
                    <text x={CX} y={CY + 88} textAnchor="middle" className="orb-effects">
                        {s.worldEffects.map(e => `${e.type} (${e.daysLeft}d)`).join(' · ')}
                    </text>
                )}
            </g>

            {groups.map(({ ring, tiles }, gi) => (
                <g key={gi}>
                    {tiles.map(t => {
                        const p = pos[t.id];
                        const { w, h } = orbitTileSize(ring);
                        const st = t.kind === 'state' ? STATES[t.stateId!] : null;
                        const owner = st ? ownerOfTile(s, st.id) : null;
                        const b = st && owner ? owner.buildings[st.id] : undefined;
                        const small = ring === 'Middle';
                        return (
                            <g key={t.id} transform={`translate(${p.x},${p.y}) rotate(${p.a})`} className={`orb-tile${moving && moving.tile === t.id ? ' tile-moving' : ''}`} onClick={() => onTile?.(t.id)}>
                                <rect x={-w / 2 + 2} y={-h / 2 + 4} width={w} height={h} rx={10} fill="#000" opacity={0.5} />
                                <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={10} fill="url(#orb-tile)" stroke="#7df0ff" strokeOpacity={0.45} strokeWidth={1.1} />
                                {st ? (
                                    <>
                                        <rect x={-w / 2} y={h / 2 - 10} width={w} height={10} fill={COUNTRY_COLOR[st.country]} opacity={0.95} />
                                        <text y={small ? -h / 2 + 13 : -h / 2 + 16} textAnchor="middle" className={small ? 'orb-name-sm' : 'orb-name'}>{st.name}</text>
                                        {!small && <text y={-h / 2 + 34} textAnchor="middle" className="orb-price">{st.price.toLocaleString('en-US')}</text>}
                                        {owner && <rect x={-w / 2} y={-h / 2} width={w} height={5.5} rx={2} fill={owner.color} />}
                                        {b?.rent && <text x={-w / 2 + 6} y={-h / 2 + (small ? 24 : 28)} className="orb-b">{b.rent.type === 'house' ? `H${b.rent.level}` : `HT${b.rent.level}`}</text>}
                                        {b?.special && <text x={w / 2 - 6} y={-h / 2 + (small ? 24 : 28)} textAnchor="end" className="orb-b">
                                            {b.special.type === 'factory' ? `F${b.special.level}` : b.special.type === 'hospital' ? `+${b.special.level}` : `S${b.special.level}`}</text>}
                                        <title>{st.name}, {st.country} ({st.ring}) - {st.price.toLocaleString('en-US')}, rent {st.rent.toLocaleString('en-US')}</title>
                                    </>
                                ) : (
                                    <>
                                        <circle r={Math.min(w, h) * 0.28} fill="none" stroke="#7df0ff" strokeOpacity={0.55} strokeWidth={1.3} />
                                        <text y={0} textAnchor="middle" className="orb-icon">{KIND_ICON[t.kind]}</text>
                                        {!small && <text y={h / 2 - 6} textAnchor="middle" className="orb-slabel">{KIND_LABEL[t.kind]}</text>}
                                        <title>{t.label}</title>
                                    </>
                                )}
                                <Tokens s={s} tileId={t.id} x={-w / 2 + 10} y={h / 2 - 6} moving={moving} />
                            </g>
                        );
                    })}
                </g>
            ))}
        </svg>
    );
}
