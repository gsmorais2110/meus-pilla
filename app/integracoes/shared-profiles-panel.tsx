"use client";

import { FormEvent, useEffect, useState } from "react";

type GroupMember = {
  id: number;
  displayName: string;
  role: "owner" | "member" | "viewer";
  isCurrentUser: boolean;
  telegramLinked: boolean;
  telegramUsername: string | null;
};

type GroupStatus = {
  id: string;
  name: string;
  role: "owner" | "member" | "viewer";
  members: GroupMember[];
};

export function SharedProfilesPanel({ userName }: { userName: string }) {
  const [group, setGroup] = useState<GroupStatus | null | undefined>(undefined);
  const [inviteCode, setInviteCode] = useState("");
  const [inviteExpiresAt, setInviteExpiresAt] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function refresh() {
    const response = await fetch("/api/profiles", { cache: "no-store" });
    if (response.ok) {
      const payload = await response.json() as { group: GroupStatus | null };
      setGroup(payload.group);
    } else {
      setMessage("Não foi possível carregar os perfis.");
    }
  }

  useEffect(() => { refresh(); }, []);

  async function runAction(body: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/profiles", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json() as { error?: string; invite?: { code: string; expiresAt: string } };
      if (!response.ok) {
        setMessage(payload.error === "Invite expired or invalid" ? "O convite expirou ou não é válido." : "Não foi possível concluir esta ação.");
        return false;
      }
      if (payload.invite) {
        setInviteCode(payload.invite.code);
        setInviteExpiresAt(payload.invite.expiresAt);
      }
      await refresh();
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (await runAction({ action: "create_group", name: String(form.get("name")) })) {
      setMessage("Grupo criado. Envie o código para a pessoa que participará.");
    }
  }

  async function joinGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (await runAction({ action: "join_group", code: String(form.get("code")) })) {
      setMessage("Perfil integrado como somente leitura. O responsável pode liberar a edição em Integrações.");
    }
  }

  async function toggleMemberWrite(member: GroupMember) {
    const role = member.role === "viewer" ? "member" : "viewer";
    if (await runAction({ action: "set_member_role", memberId: member.id, role })) {
      setMessage(role === "member" ? `${member.displayName} agora pode editar o painel.` : `${member.displayName} agora está como somente leitura.`);
    }
  }

  async function removeMember(member: GroupMember) {
    if (!window.confirm(`Remover ${member.displayName} do grupo financeiro?`)) return;
    if (await runAction({ action: "remove_member", memberId: member.id })) setMessage("Perfil removido do grupo.");
  }

  async function leaveGroup() {
    if (!window.confirm("Sair do grupo e voltar ao seu painel individual?")) return;
    if (await runAction({ action: "leave_group" })) setMessage("Você saiu do grupo financeiro.");
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteCode);
    } catch {
      setCopied(false);
      setMessage("Não consegui copiar aqui. Copie o código na mão, tocando e segurando nele.");
      return;
    }
    setCopied(true);
    setMessage("Código copiado.");
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <article className="integration-card profiles-card">
      <div className="integration-user"><span>◎</span><div><small>PERFIS CENTRALIZADOS</small><strong>{group?.name ?? "Grupo financeiro"}</strong></div></div>
      {group === undefined ? <div className="integration-loading">Carregando perfis…</div> : group === null ? (
        <div className="profiles-onboarding">
          <h2>Centralize com outra pessoa</h2>
          <p>Cada pessoa entra com a própria conta e conecta o próprio Telegram. Os registros passam a alimentar o mesmo painel.</p>
          <form onSubmit={createGroup}>
            <label><span>Nome do grupo</span><input name="name" defaultValue={`Finanças de ${userName.split(/\s+/)[0]}`} maxLength={80} required /></label>
            <button className="primary-button" type="submit" disabled={busy}>{busy ? "Criando…" : "Criar grupo e convidar"}</button>
          </form>
          <div className="profiles-divider"><span>ou</span></div>
          <form onSubmit={joinGroup}>
            <label><span>Código recebido</span><input name="code" placeholder="ABCD-EFGH-JKLM-NPQR" autoComplete="off" required /></label>
            <button className="cancel-button" type="submit" disabled={busy}>Entrar em um grupo</button>
          </form>
        </div>
      ) : (
        <div className="profiles-active">
          <div className="profiles-heading"><div><h2>{group.name}</h2><p>{group.members.length} perfil{group.members.length !== 1 ? "is" : ""} compartilhando o painel</p></div><span>{group.role === "owner" ? "Responsável" : group.role === "member" ? "Pode editar" : "Somente leitura"}</span></div>
          <div className="profiles-list">
            {group.members.map((member) => (
              <div className="profile-member" key={member.id}>
                <span>{member.displayName.slice(0, 1).toUpperCase()}</span>
                <div><strong>{member.displayName}{member.isCurrentUser ? " · você" : ""}</strong><small>{member.role === "owner" ? "Responsável" : member.role === "member" ? "Pode editar" : "Somente leitura"} · {member.telegramLinked ? member.telegramUsername ? `Telegram @${member.telegramUsername}` : "Telegram conectado" : "Telegram não conectado"}</small></div>
                {group.role === "owner" && member.role !== "owner" && <button type="button" onClick={() => toggleMemberWrite(member)} disabled={busy}>{member.role === "viewer" ? "Permitir edição" : "Somente leitura"}</button>}
                {group.role === "owner" && member.role !== "owner" && <button type="button" onClick={() => removeMember(member)} disabled={busy}>Remover</button>}
              </div>
            ))}
          </div>
          {group.role === "owner" ? (
            <>
              {inviteCode ? (
                <div className="profile-invite">
                  <small>CONVITE DE USO ÚNICO</small><strong>{inviteCode}</strong>
                  <span>Válido até {new Date(inviteExpiresAt).toLocaleString("pt-BR", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}</span>
                  <button className={`cancel-button ${copied ? "is-copied" : ""}`} type="button" onClick={copyInvite} aria-live="polite">{copied ? "✓ Copiado" : "Copiar código"}</button>
                </div>
              ) : <button className="primary-button profiles-main-action" type="button" disabled={busy} onClick={() => runAction({ action: "generate_invite" })}>{busy ? "Gerando…" : "Convidar outro perfil"}</button>}
              {inviteCode && <button className="profiles-text-button" type="button" disabled={busy} onClick={() => { setCopied(false); runAction({ action: "generate_invite" }); }}>Gerar outro código</button>}
            </>
          ) : <button className="cancel-button profiles-main-action" type="button" disabled={busy} onClick={leaveGroup}>Sair do grupo</button>}
        </div>
      )}
      {message && <p className="integration-message">{message}</p>}
    </article>
  );
}
