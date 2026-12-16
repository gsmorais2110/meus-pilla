"use client";

import { useEffect, useState } from "react";

type LinkStatus = {
  configured: boolean;
  botUsername: string | null;
  linkedChatId: string | null;
  linkedUsername: string | null;
  linkCode: string | null;
  expiresAt: string | null;
};

export function TelegramLinkPanel({ userName }: { userName: string }) {
  const [status, setStatus] = useState<LinkStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState("");

  async function refresh() {
    const response = await fetch("/api/telegram/link", { cache: "no-store" });
    if (response.ok) setStatus(await response.json());
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function generateCode() {
    const replacingCode = Boolean(status?.linkCode);
    setMessage("");
    setGenerating(true);
    try {
      const response = await fetch("/api/telegram/link", { method: "POST" });
      if (!response.ok) {
        setMessage("Não foi possível gerar o vínculo.");
        return;
      }
      const result = await response.json() as { code: string; expiresAt: string; botUsername: string };
      setStatus((current) => current ? { ...current, linkCode: result.code, expiresAt: result.expiresAt, botUsername: result.botUsername } : null);
      if (replacingCode) setMessage("Novo código gerado. O código anterior foi cancelado.");
    } finally {
      setGenerating(false);
    }
  }

  async function unlink() {
    await fetch("/api/telegram/link", { method: "DELETE" });
    await refresh();
    setMessage("Telegram desvinculado.");
  }

  const botLink = status?.botUsername && status.linkCode
    ? `https://t.me/${status.botUsername}?start=${status.linkCode}`
    : null;

  return (
    <article className="integration-card">
      <div className="integration-user"><span>{userName.slice(0, 1).toUpperCase()}</span><div><small>Conta conectada</small><strong>{userName}</strong></div></div>
      {loading ? <div className="integration-loading">Carregando integração…</div> : !status?.configured ? (
        <div className="integration-notice">
          <span>!</span>
          <div><strong>Bot do Telegram em preparação</strong><p>A estrutura do Meus Pilla está pronta. Falta ativar o bot para liberar o botão de conexão.</p></div>
        </div>
      ) : status.linkedChatId ? (
        <div className="linked-state">
          <span className="linked-check">✓</span>
          <h2>Telegram conectado</h2>
          <p>{status.linkedUsername ? `@${status.linkedUsername}` : "Conversa privada vinculada"}</p>
          <button className="cancel-button" type="button" onClick={unlink}>Desvincular Telegram</button>
        </div>
      ) : (
        <>
          <div className="link-steps">
            <div><span>1</span><p>Gere um vínculo temporário.</p></div>
            <div><span>2</span><p>Abra <b>@{status.botUsername}</b> no Telegram.</p></div>
            <div><span>3</span><p>Toque em Iniciar; a conversa será conectada.</p></div>
          </div>
          {botLink ? (
            <>
              <a className="primary-button integration-button" href={botLink} target="_blank" rel="noreferrer">Abrir bot no Telegram</a>
              <div className="link-code"><small>OU ENVIE MANUALMENTE</small><strong>VINCULAR {status.linkCode}</strong><span>Válido por 30 minutos</span></div>
              <button className="cancel-button" type="button" onClick={generateCode} disabled={generating}>{generating ? "Gerando…" : "Gerar novo código"}</button>
            </>
          ) : <button className="primary-button integration-button" type="button" onClick={generateCode} disabled={generating}>{generating ? "Gerando…" : "Gerar código de conexão"}</button>}
        </>
      )}
      {message && <p className="integration-message">{message}</p>}
      <a className="back-link" href="/">← Voltar ao painel</a>
    </article>
  );
}
