"use client";

import { useEffect, useRef, useState } from "react";

/** On-screen movement stick; writes a normalised {x, y} the Walker reads. */
export default function Joystick({ moveRef }: { moveRef: React.RefObject<{ x: number; y: number }> }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const update = (e: React.PointerEvent) => {
    const b = base.current!.getBoundingClientRect();
    const R = b.width / 2;
    let dx = e.clientX - b.left - R;
    let dy = e.clientY - b.top - R;
    const d = Math.hypot(dx, dy);
    if (d > R) {
      dx = (dx / d) * R;
      dy = (dy / d) * R;
    }
    setKnob({ x: dx, y: dy });
    moveRef.current.x = dx / R;
    moveRef.current.y = -dy / R; // pushing up walks forward
  };
  const reset = () => {
    setKnob({ x: 0, y: 0 });
    moveRef.current.x = moveRef.current.y = 0;
  };

  // the stick disappears when a painting opens, even with a thumb still on it
  useEffect(() => {
    const move = moveRef.current;
    return () => {
      move.x = move.y = 0;
    };
  }, [moveRef]);

  return (
    <div
      ref={base}
      className="joystick"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && update(e)}
      onPointerUp={reset}
      onPointerCancel={reset}
    >
      <div className="joystick-ring" />
      <div className="joystick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}
