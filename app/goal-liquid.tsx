"use client";

/**
 * Meta de economia como líquido enchendo um recipiente.
 *
 * O nível é o dado real da caixinha (guardado ÷ meta), sem nenhum número
 * inventado: sem meta cadastrada, mostra o recipiente vazio e convida a
 * criar a meta. Com os valores escondidos, o recipiente inteiro é borrado,
 * igual aos gráficos, e o rótulo acessível não revela o percentual.
 * As animações (onda, bolhas e enchimento) são desligadas pelo bloco
 * global de prefers-reduced-motion em globals.css.
 */

import { RollingNumber } from "./rolling-number";

type GoalLiquidProps = {
  name: string;
  amount: number;
  target: number;
  valuesHidden: boolean;
  onConfigure: () => void;
};

const BUBBLES = [
  { left: "18%", size: 7, delay: "0s", duration: "3.6s" },
  { left: "38%", size: 5, delay: "1.1s", duration: "4.4s" },
  { left: "58%", size: 8, delay: "0.6s", duration: "4s" },
  { left: "76%", size: 5, delay: "1.8s", duration: "3.4s" },
];

export function GoalLiquid({ name, amount, target, valuesHidden, onConfigure }: GoalLiquidProps) {
  if (target <= 0) {
    return (
      <div className="goal-liquid-empty">
        <div className="goal-liquid-vessel is-empty" aria-hidden="true" />
        <div>
          <strong>Nenhuma meta definida ainda</strong>
          <p>Defina um valor para guardar e acompanhe o recipiente enchendo conforme você deposita na caixinha.</p>
          <button className="secondary-button" type="button" onClick={onConfigure}>
            Criar meta
          </button>
        </div>
      </div>
    );
  }

  const percent = Math.min(100, Math.max(0, (amount / target) * 100));
  const roundedPercent = Math.round(percent);

  return (
    <div
      className={`goal-liquid ${valuesHidden ? "is-hidden" : ""}`}
      role="img"
      aria-label={valuesHidden
        ? "Progresso da meta, com valores ocultos"
        : `${name}: ${roundedPercent}% da meta guardado`}
    >
      <div className="goal-liquid-vessel" aria-hidden="true">
        <div className="goal-liquid-fill" style={{ height: `${percent}%` }}>
          {percent > 0 && percent < 100 && (
            <svg className="goal-liquid-wave" viewBox="0 0 240 14" preserveAspectRatio="none">
              <path d="M0 8 Q 15 0 30 8 T 60 8 T 90 8 T 120 8 T 150 8 T 180 8 T 210 8 T 240 8 L240 14 L0 14 Z" />
            </svg>
          )}
          {percent > 4 && (
            <span className="goal-liquid-bubbles">
              {BUBBLES.map((bubble) => (
                <span
                  key={bubble.left}
                  className="goal-liquid-bubble"
                  style={{
                    left: bubble.left,
                    width: bubble.size,
                    height: bubble.size,
                    animationDelay: bubble.delay,
                    animationDuration: bubble.duration,
                  }}
                />
              ))}
            </span>
          )}
        </div>
        <strong className="goal-liquid-percent"><RollingNumber value={roundedPercent} hidden={valuesHidden} format="percent" /></strong>
      </div>
    </div>
  );
}
