"use client";

/**
 * Número que gira: contador rolando do valor anterior até o valor real
 * (saldo disponível e meta da caixinha). Só anima o que já existe —
 * nenhum número inventado; sem meta, a tela segue no estado vazio.
 *
 * Privacidade: com os valores escondidos a animação é cancelada na hora
 * e o texto vira máscara ("R$ ••••" / "••%"), então o valor real não
 * aparece nem no meio da rolagem, nem no DOM, nem no leitor de tela.
 * Ao mostrar de novo, rola de zero até o valor. O borrão existente do
 * botão de ocultar continua valendo por cima.
 *
 * prefers-reduced-motion: mostra o valor final direto, sem rolar.
 */

import { useEffect, useRef, useState } from "react";

type RollingNumberProps = {
  value: number;
  hidden?: boolean;
  format?: "money" | "percent";
};

const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
});

const DURATION_MS = 750;

function formatValue(value: number, format: "money" | "percent") {
  return format === "percent" ? `${Math.round(value)}%` : money.format(value);
}

export function RollingNumber({ value, hidden = false, format = "money" }: RollingNumberProps) {
  const [display, setDisplay] = useState(0);
  const displayRef = useRef(0);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    function cancel() {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    }

    if (hidden) {
      // Escondeu no meio da rolagem: para já e volta pra máscara.
      // O próximo "mostrar" rola de zero, sem expor o valor guardado.
      cancel();
      displayRef.current = 0;
      return;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || displayRef.current === value) {
      cancel();
      displayRef.current = value;
      frameRef.current = requestAnimationFrame(() => setDisplay(value));
      return cancel;
    }

    const from = displayRef.current;
    const start = performance.now();
    function step(now: number) {
      const progress = Math.min(1, (now - start) / DURATION_MS);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = from + (value - from) * eased;
      displayRef.current = current;
      setDisplay(current);
      frameRef.current = progress < 1 ? requestAnimationFrame(step) : null;
    }
    cancel();
    frameRef.current = requestAnimationFrame(step);
    return cancel;
  }, [value, hidden]);

  if (hidden) {
    return (
      <span className="rolling-number" aria-label="Valor oculto">
        <span aria-hidden="true">{format === "percent" ? "••%" : "R$ ••••"}</span>
      </span>
    );
  }

  return (
    <span className="rolling-number" aria-label={formatValue(value, format)}>
      <span aria-hidden="true">{formatValue(display, format)}</span>
    </span>
  );
}
