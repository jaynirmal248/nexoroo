// Shared bits for the board concept renderers.
import React from 'react';
import type { GameState } from '../../engine/types';
import { STATES, COUNTRIES } from '../../engine/data';

export const COUNTRY_COLOR: Record<string, string> = Object.fromEntries(COUNTRIES.map(c => [c.name, c.color]));

export const KIND_ICON: Record<string, string> = {
    start: '★', foryn: 'F', zephyr: 'Z', bank: '🏦', tax: '₮', university: '🎓',
    casino: '🎰', airport: '✈', stock: '📈', court: '⚖', cityhospital: '+',
};

export const KIND_LABEL: Record<string, string> = {
    start: 'START', foryn: 'FORYN', zephyr: 'ZEPHYR', bank: 'BANK', tax: 'TAX', university: 'UNIVERSITY',
    casino: 'CASINO', airport: 'AIRPORT', stock: 'STOCKS', court: 'COURT', cityhospital: 'HOSPITAL',
};

export function DiceFace({ v, x, y = -18, size = 36 }: { v: number; x: number; y?: number; size?: number }) {
    const u = size / 36;
    const pip: Record<number, [number, number][]> = {
        1: [[18, 18]],
        2: [[9, 9], [27, 27]],
        3: [[9, 9], [18, 18], [27, 27]],
        4: [[9, 9], [27, 9], [9, 27], [27, 27]],
        5: [[9, 9], [27, 9], [18, 18], [9, 27], [27, 27]],
        6: [[9, 8], [27, 8], [9, 18], [27, 18], [9, 28], [27, 28]],
    };
    return (
        <g transform={`translate(${x},${y}) scale(${u})`} className="dice">
            <rect width="36" height="36" rx="7" className="dice-face" />
            {pip[v].map(([px, py], i) => <circle key={i} cx={px} cy={py} r="3.4" className="dice-pip" />)}
        </g>
    );
}

// Character tokens, Monopoly style: each player gets their own piece.
export type TokenKind = 'car' | 'hat' | 'ship' | 'paw';
export const TOKEN_KINDS: TokenKind[] = ['car', 'hat', 'ship', 'paw'];

function TokenShape({ kind, color, jail }: { kind: TokenKind; color: string; jail: boolean }) {
    const stroke = jail ? '#111' : '#fff';
    switch (kind) {
        case 'car':
            return (
                <g>
                    <rect x={-9} y={-2} width={18} height={6.5} rx={3} fill={color} stroke={stroke} strokeWidth={1.1} />
                    <rect x={-5} y={-7} width={10} height={6} rx={2.5} fill={color} stroke={stroke} strokeWidth={1.1} />
                    <circle cx={-5} cy={5} r={2.5} fill="#20242c" stroke={stroke} strokeWidth={0.9} />
                    <circle cx={5} cy={5} r={2.5} fill="#20242c" stroke={stroke} strokeWidth={0.9} />
                </g>
            );
        case 'hat':
            return (
                <g>
                    <ellipse cx={0} cy={4} rx={9} ry={2.8} fill={color} stroke={stroke} strokeWidth={1.1} />
                    <rect x={-5.5} y={-8} width={11} height={11} rx={1.5} fill={color} stroke={stroke} strokeWidth={1.1} />
                    <rect x={-5.5} y={0.4} width={11} height={2.6} fill="#20242c" opacity={0.65} />
                </g>
            );
        case 'ship':
            return (
                <g>
                    <path d="M-9 1 L9 1 L6 7 L-6 7 Z" fill={color} stroke={stroke} strokeWidth={1.1} />
                    <rect x={-0.8} y={-9} width={1.6} height={10} fill={color} stroke={stroke} strokeWidth={0.7} />
                    <path d="M1.2 -8.5 L7.5 0 L1.2 0 Z" fill={color} stroke={stroke} strokeWidth={0.9} />
                </g>
            );
        case 'paw':
            return (
                <g>
                    <ellipse cx={0} cy={2.6} rx={5.2} ry={4.4} fill={color} stroke={stroke} strokeWidth={1.1} />
                    <circle cx={-5.6} cy={-2.6} r={2} fill={color} stroke={stroke} strokeWidth={0.9} />
                    <circle cx={-1.9} cy={-4.6} r={2} fill={color} stroke={stroke} strokeWidth={0.9} />
                    <circle cx={1.9} cy={-4.6} r={2} fill={color} stroke={stroke} strokeWidth={0.9} />
                    <circle cx={5.6} cy={-2.6} r={2} fill={color} stroke={stroke} strokeWidth={0.9} />
                </g>
            );
    }
}

export function Tokens({ s, tileId, x, y, layout = 'row', moving }: { s: GameState; tileId: number; x: number; y: number; layout?: 'row' | 'grid'; moving?: MovingInfo | null }) {
    return (
        <g>
            {s.players.map((p, pi) => {
                if (p.position !== tileId || p.eliminated) return null;
                const isMoving = moving && moving.player === pi;
                const tx = x + (layout === 'row' ? pi * 26 : (pi % 2) * 26);
                const ty = y + (layout === 'row' ? 0 : Math.floor(pi / 2) * 24);
                return (
                    <g key={pi} transform={`translate(${tx},${ty}) scale(${isMoving ? 2 : 1.6})`}
                        className={`token${pi === s.currentPlayer ? ' token-active' : ''}${isMoving ? ' token-moving token-hop' : ''}`}>
                        <TokenShape kind={TOKEN_KINDS[pi % TOKEN_KINDS.length]} color={p.color} jail={p.inJail} />
                    </g>
                );
            })}
        </g>
    );
}

export const ownerOfTile = (s: GameState, stateId: number) => {
    const oi = s.stateOwners[stateId];
    return oi === null || oi === undefined ? null : s.players[oi];
};

export const stateName = (stateId: number) => STATES[stateId];

// Which token is currently stepping around the board, and which tile it is on.
export interface MovingInfo { player: number; tile: number }
