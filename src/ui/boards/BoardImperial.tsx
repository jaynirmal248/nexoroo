// Concept A: "Imperial" - three square loops, tiles oriented along the path,
// layered depth: shadow plate, enamel body, country band, gold trim.
import React, { useMemo } from 'react';
import type { GameState, Ring } from '../../engine/types';
import { STATES, TILES } from '../../engine/data';
import { COUNTRY_COLOR, KIND_ICON, KIND_LABEL, DiceFace, Tokens, ownerOfTile, MovingInfo } from './common';

interface Pt { x: number; y: number }

function ringPoints(cx: number, cy: number, half: number, count: number): Pt[] {
    const side = half * 2, per = side * 4, step = per / count;
    const pts: Pt[] = [];
    for (let i = 0; i < count; i++) {
        const d = i * step;
        let x: number, y: number;
        if (d < side) { x = -half + d; y = -half; }
        else if (d < side * 2) { x = half; y = -half + (d - side); }
        else if (d < side * 3) { x = half - (d - side * 2); y = half; }
        else { x = -half; y = half - (d - side * 3); }
        pts.push({ x: cx + x, y: cy + y });
    }
    return pts;
}

function tileSize(ring: Ring): { w: number; h: number } {
    if (ring === 'Outer') return { w: 92, h: 62 };
    if (ring === 'Middle') return { w: 41, h: 56 };
    return { w: 60, h: 54 };
}

export function BoardImperial({ s, moving, onTile }: { s: GameState; moving?: MovingInfo | null; onTile?: (tileId: number) => void }) {
    const CX = 600, CY = 600;
    const groups = useMemo(() => {
        return (['Outer', 'Middle', 'Center'] as Ring[]).map(r => {
            const tiles = TILES.filter(t => t.ring === r);
            return {
                ring: r,
                tiles,
                pts: ringPoints(CX, CY, r === 'Outer' ? 508 : r === 'Middle' ? 306 : 178, tiles.length),
            };
        });
    }, []);

    const tilePos: Record<number, { x: number; y: number; a: number }> = {};
    groups.forEach(({ tiles, pts }) => {
        tiles.forEach((t, i) => {
            const prev = pts[(i - 1 + pts.length) % pts.length];
            const next = pts[(i + 1) % pts.length];
            const a = Math.atan2(next.y - prev.y, next.x - prev.x) * 180 / Math.PI;
            tilePos[t.id] = { x: pts[i].x, y: pts[i].y, a };
        });
    });

    return (
        <svg viewBox="0 0 1200 1200" className="board-svg board-imperial">
            <defs>
                <radialGradient id="imp-felt" cx="50%" cy="42%" r="75%">
                    <stop offset="0%" stopColor="#1d3a4a" />
                    <stop offset="60%" stopColor="#12242f" />
                    <stop offset="100%" stopColor="#0a161d" />
                </radialGradient>
                <linearGradient id="imp-tile" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#25353f" />
                    <stop offset="100%" stopColor="#16242c" />
                </linearGradient>
                <linearGradient id="imp-gold" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#f4d47c" />
                    <stop offset="50%" stopColor="#c9a24b" />
                    <stop offset="100%" stopColor="#8a6b28" />
                </linearGradient>
            </defs>
            <rect width="1200" height="1200" fill="url(#imp-felt)" />
            {[508, 306, 178].map((h, i) => (
                <rect key={i} x={CX - h} y={CY - h} width={h * 2} height={h * 2} fill="none"
                    stroke="#c9a24b" strokeOpacity={0.22 - i * 0.05} strokeWidth={i === 0 ? 2 : 1.2} rx={26} />
            ))}
            {[[CX - 508, CY - 508], [CX + 508, CY - 508], [CX + 508, CY + 508], [CX - 508, CY + 508]].map(([x, y], i) => (
                <g key={i} transform={`translate(${x},${y}) rotate(45)`}>
                    <rect x={-14} y={-14} width={28} height={28} rx={5} fill="url(#imp-gold)" opacity={0.9} />
                    <rect x={-7} y={-7} width={14} height={14} rx={3} fill="#0a161d" />
                </g>
            ))}

            <g className="hub">
                <rect x={CX - 190} y={CY - 100} width={380} height={216} rx={18} fill="#0d1b23" stroke="url(#imp-gold)" strokeWidth={2.5} />
                <rect x={CX - 182} y={CY - 92} width={364} height={200} rx={13} fill="none" stroke="#c9a24b" strokeOpacity={0.35} />
                <text x={CX} y={CY - 54} textAnchor="middle" className="imp-title">NEXORO</text>
                <text x={CX} y={CY - 28} textAnchor="middle" className="imp-sub">Day {s.day} · Turn {s.turnNumber}</text>
                {s.dice ? (
                    <g transform={`translate(${CX},${CY + 22})`}>
                        <DiceFace v={s.dice[0]} x={-46} y={-20} size={40} />
                        <DiceFace v={s.dice[1]} x={6} y={-20} size={40} />
                    </g>
                ) : (
                    <text x={CX} y={CY + 32} textAnchor="middle" className="imp-sub">roll to play</text>
                )}
                <text x={CX} y={CY + 74} textAnchor="middle" className="imp-decks">Foryn {s.forynDeck.length} · Zephyr {s.zephyrDeck.length}</text>
                {s.worldEffects.length > 0 && (
                    <text x={CX} y={CY + 98} textAnchor="middle" className="imp-effects">
                        {s.worldEffects.map(e => `${e.type} (${e.daysLeft}d)`).join(' · ')}
                    </text>
                )}
            </g>

            {groups.map(({ ring, tiles }) => (
                <g key={ring}>
                    {tiles.map(t => {
                        const p = tilePos[t.id];
                        const { w, h } = tileSize(ring);
                        const st = t.kind === 'state' ? STATES[t.stateId!] : null;
                        const owner = st ? ownerOfTile(s, st.id) : null;
                        const b = st && owner ? owner.buildings[st.id] : undefined;
                        const small = ring === 'Middle';
                        return (
                            <g key={t.id} transform={`translate(${p.x},${p.y}) rotate(${p.a})`} className={`imp-tile${moving && moving.tile === t.id ? ' tile-moving' : ''}`} onClick={() => onTile?.(t.id)}>
                                <rect x={-w / 2 + 3} y={-h / 2 + 4} width={w} height={h} rx={7} fill="#000" opacity={0.45} />
                                <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={7} fill="url(#imp-tile)" stroke="#c9a24b" strokeOpacity={0.5} strokeWidth={1.2} />
                                {st ? (
                                    <>
                                        <rect x={-w / 2} y={h / 2 - 11} width={w} height={11} fill={COUNTRY_COLOR[st.country]} />
                                        <text y={small ? -h / 2 + 12 : -h / 2 + 15} textAnchor="middle" className={small ? 'imp-name-sm' : 'imp-name'}>{st.name}</text>
                                        {!small && <text y={-h / 2 + 31} textAnchor="middle" className="imp-price">{st.price.toLocaleString('en-US')}</text>}
                                        {owner && <rect x={-w / 2} y={-h / 2} width={w} height={6} fill={owner.color} />}
                                        {b?.rent && <text x={-w / 2 + 6} y={-h / 2 + (small ? 22 : 26)} className="imp-b">{b.rent.type === 'house' ? `H${b.rent.level}` : `HT${b.rent.level}`}</text>}
                                        {b?.special && <text x={w / 2 - 6} y={-h / 2 + (small ? 22 : 26)} textAnchor="end" className="imp-b">
                                            {b.special.type === 'factory' ? `F${b.special.level}` : b.special.type === 'hospital' ? `+${b.special.level}` : `S${b.special.level}`}</text>}
                                        <title>{st.name}, {st.country} ({st.ring}) - {st.price.toLocaleString('en-US')}, rent {st.rent.toLocaleString('en-US')}</title>
                                    </>
                                ) : (
                                    <>
                                        <circle r={Math.min(w, h) * 0.3} fill="none" stroke="#c9a24b" strokeOpacity={0.6} strokeWidth={1.4} />
                                        <text y={-1} textAnchor="middle" className="imp-icon">{KIND_ICON[t.kind]}</text>
                                        {!small && <text y={h / 2 - 6} textAnchor="middle" className="imp-slabel">{KIND_LABEL[t.kind]}</text>}
                                        <title>{t.label}</title>
                                    </>
                                )}
                                <Tokens s={s} tileId={t.id} x={-w / 2 + 10} y={h / 2 - 7} moving={moving} />
                            </g>
                        );
                    })}
                </g>
            ))}
        </svg>
    );
}

