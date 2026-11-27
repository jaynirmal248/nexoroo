// Game-feel layer: tumbling dice overlay and big card pop-ups. Purely visual - the engine already knows the outcome.
import React from 'react';
import type { PendingKind } from '../engine/types';
import { FORYN, ZEPHYR } from '../engine/data';

const PIPS: Record<number, [number, number][]> = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[26, 26], [50, 50], [74, 74]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
    6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

export function Die({ v, tumbling }: { v: number; tumbling: boolean }) {
    return (
        <div className={`die-big${tumbling ? ' die-tumble' : ' die-settle'}`}>
            {PIPS[v].map(([x, y], i) => (
                <span key={i} className="die-pip-big" style={{ left: `${x}%`, top: `${y}%` }} />
            ))}
        </div>
    );
}

// Centered dice theatre: tumbles with random faces, then settles on the real roll.
export function DiceOverlay({ name, color, final, tumbling }: {
    name: string; color: string; final: [number, number] | null; tumbling: boolean;
}) {
    const [faces, setFaces] = React.useState<[number, number]>([3, 4]);
    React.useEffect(() => {
        if (!tumbling) {
            if (final) setFaces(final);
            return;
        }
        const t = setInterval(() => {
            setFaces([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]);
        }, 85);
        return () => clearInterval(t);
    }, [tumbling, final]);
    return (
        <div className="dice-overlay">
            <div className="dice-overlay-box">
                <div className="dice-overlay-name" style={{ color }}>{name} rolls</div>
                <div className="dice-overlay-dice">
                    <Die v={faces[0]} tumbling={tumbling} />
                    <Die v={faces[1]} tumbling={tumbling} />
                </div>
                {!tumbling && final && (
                    <div className={`dice-overlay-total${final[0] === 6 && final[1] === 6 ? ' dice-double6' : ''}`}>
                        {final[0] + final[1]}{final[0] === 6 && final[1] === 6 ? ' - DOUBLE SIX!' : ''}
                    </div>
                )}
            </div>
        </div>
    );
}

type ResultPending = Extract<PendingKind, { kind: 'result' }>;

// Big physical-card pop-up for Foryn / Zephyr draws. Human taps Continue; AI cards auto-clear.
export function CardPopup({ pend, watch, onContinue }: {
    pend: ResultPending; watch?: boolean; onContinue?: () => void;
}) {
    const foryn = pend.deck === 'foryn';
    const card = pend.cardIndex !== undefined
        ? (foryn ? FORYN[pend.cardIndex] : ZEPHYR[pend.cardIndex]) : null;
    return (
        <div className="modal-overlay">
            <div className={`cardpopup ${foryn ? 'cardpopup-foryn' : 'cardpopup-zephyr'}`}>
                <div className="cardpopup-ribbon">{foryn ? 'FORYN' : 'ZEPHYR'}</div>
                <div className="cardpopup-body">
                    {card && <div className="cardpopup-tag">{card.tag}</div>}
                    <div className="cardpopup-name">{pend.title || card?.name}</div>
                    {card && <div className="cardpopup-effect">{card.effect}</div>}
                    {pend.lines.length > 0 && (
                        <ul className="cardpopup-lines">{pend.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
                    )}
                </div>
                {watch
                    ? <div className="modal-watch-tag">Computer drew this card</div>
                    : <button className="btn btn-primary cardpopup-btn" onClick={onContinue}>Continue</button>}
            </div>
        </div>
    );
}
