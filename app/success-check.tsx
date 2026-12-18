"use client";

/**
 * Certinho que se desenha ao lançar uma movimentação: o círculo e o
 * traço são desenhados via stroke-dashoffset (CSS em globals.css).
 * O estado final é o desenho completo, então com
 * prefers-reduced-motion (animação desligada pelo bloco global) o
 * certinho aparece pronto, sem movimento.
 */

export function SuccessCheck() {
  return (
    <svg className="success-check" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle className="success-check-circle" cx="12" cy="12" r="10" fill="none" strokeWidth="2" />
      <path
        className="success-check-mark"
        d="M7 12.5 L10.5 16 L17 8.5"
        fill="none"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
