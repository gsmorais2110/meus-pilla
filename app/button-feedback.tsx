"use client";

/**
 * Retorno visual dos botões úteis (esboço aprovado): spinner enquanto
 * salva, trava contra toque duplo (disabled + guarda no handler) e
 * certinho ao concluir. O tremor de erro aponta o campo e a causa vai
 * em texto ao lado; com prefers-reduced-motion o bloco global do
 * globals.css desliga tremor/elástico e o spinner fica parado, mas o
 * texto ("Salvando…", "✓ Salvo", causa do erro) continua dizendo tudo.
 */

export type SavePhase = "idle" | "saving" | "saved";

export function wait(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

export function ButtonSpinner() {
  return <span className="button-spinner" aria-hidden="true" />;
}

/** Conteúdo do botão de salvar em cada fase, sem mudar o gesto (clique simples). */
export function SaveButtonContent({
  phase,
  idle,
  saving = "Salvando…",
  saved = "✓ Salvo",
}: {
  phase: SavePhase;
  idle: string;
  saving?: string;
  saved?: string;
}) {
  if (phase === "saving") return <><ButtonSpinner />{saving}</>;
  if (phase === "saved") return <>{saved}</>;
  return <>{idle}</>;
}

/** Tremer um elemento de novo mesmo se ele já tremeu (reflow entre remover e pôr a classe). */
export function shakeElement(element: HTMLElement | null) {
  if (!element) return;
  element.classList.remove("field-shake");
  void element.offsetWidth;
  element.classList.add("field-shake");
}

/**
 * Marca o campo do erro (borda vermelha), treme o bloco dele e foca nele.
 * A marca sai quando a pessoa digita de novo no campo.
 */
export function shakeField(form: HTMLFormElement, name: string) {
  const field = form.elements.namedItem(name);
  if (!(field instanceof HTMLElement)) return;
  const block = field.closest(".form-field") ?? field.closest("label") ?? field;
  block.classList.add("field-invalid");
  shakeElement(block as HTMLElement);
  field.focus();
  field.addEventListener("input", () => block.classList.remove("field-invalid"), { once: true });
}
