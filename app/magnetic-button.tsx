"use client";

/**
 * Botão imã: segue levemente o mouse (no máximo 4px, só transform, sem
 * deslocar o layout). Só age com mouse fino de verdade — media
 * (hover: hover) and (pointer: fine) e pointerType "mouse" — então no
 * toque o comportamento é o normal. Também não age com
 * prefers-reduced-motion.
 */

import { type MouseEvent, type PointerEvent, type ReactNode, useRef } from "react";

type MagneticButtonProps = {
  className?: string;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  children: ReactNode;
};

const MAX_SHIFT_PX = 4;
const PULL = 0.18;

function magneticAllowed() {
  return typeof window !== "undefined"
    && window.matchMedia("(hover: hover) and (pointer: fine)").matches
    && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function MagneticButton({ className, onClick, children }: MagneticButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    const button = buttonRef.current;
    if (!button || event.pointerType !== "mouse" || !magneticAllowed()) return;
    const rect = button.getBoundingClientRect();
    const offsetX = event.clientX - (rect.left + rect.width / 2);
    const offsetY = event.clientY - (rect.top + rect.height / 2);
    const shiftX = Math.max(-MAX_SHIFT_PX, Math.min(MAX_SHIFT_PX, offsetX * PULL));
    const shiftY = Math.max(-MAX_SHIFT_PX, Math.min(MAX_SHIFT_PX, offsetY * PULL));
    button.style.transform = `translate(${shiftX.toFixed(1)}px, ${shiftY.toFixed(1)}px)`;
  }

  function resetShift() {
    if (buttonRef.current) buttonRef.current.style.transform = "";
  }

  return (
    <button
      ref={buttonRef}
      className={`magnetic-button ${className ?? ""}`}
      type="button"
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetShift}
      onBlur={resetShift}
    >
      {children}
    </button>
  );
}
