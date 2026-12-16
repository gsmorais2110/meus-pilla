"use client";

import { useEffect, useState } from "react";
import { Icon } from "../icons";

type PermissionState = "loading" | "unsupported" | "default" | "granted" | "denied";

export function DeviceNotifications() {
  const [permission, setPermission] = useState<PermissionState>("loading");
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      setPermission("unsupported");
      return;
    }
    setPermission(Notification.permission);
    setEnabled(Notification.permission === "granted" && window.localStorage.getItem("meus-pilla-device-notifications") === "true");
    navigator.serviceWorker.register("/notification-sw.js").catch(() => undefined);
  }, []);

  async function enableNotifications() {
    setMessage("");
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      setPermission("unsupported");
      return;
    }
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result !== "granted") {
      setEnabled(false);
      window.localStorage.removeItem("meus-pilla-device-notifications");
      setMessage(result === "denied" ? "A permissão foi bloqueada. Libere as notificações nas configurações do celular ou navegador." : "A ativação não foi concluída.");
      return;
    }
    await navigator.serviceWorker.register("/notification-sw.js");
    window.localStorage.setItem("meus-pilla-device-notifications", "true");
    setEnabled(true);
    setMessage("Notificações ativadas neste aparelho.");
  }

  function disableNotifications() {
    window.localStorage.removeItem("meus-pilla-device-notifications");
    setEnabled(false);
    setMessage("Notificações desativadas neste aparelho.");
  }

  async function sendTest() {
    const registration = await navigator.serviceWorker.ready;
    await registration.showNotification("Meus Pilla está pronto", {
      body: "Você receberá avisos financeiros importantes diretamente neste aparelho.",
      icon: "/meus-pilla-icon-192.png",
      badge: "/favicon.png",
      tag: "meus-pilla-test",
      data: { url: "/" },
    });
    setMessage("Notificação de teste enviada.");
  }

  return (
    <article className="device-notification-card" aria-labelledby="device-notification-title">
      <div className="device-notification-heading">
        <span><Icon name="Bell" size={23} /></span>
        <div><p className="section-kicker">AVISOS NO CELULAR</p><h2 id="device-notification-title">Notificações do aparelho</h2><p>Receba lembretes de vencimentos, valores pendentes e outros alertas enquanto o Meus Pilla estiver aberto ou sincronizando.</p></div>
      </div>
      <div className={`device-notification-status ${enabled ? "enabled" : ""}`} role="status" aria-live="polite">
        <span aria-hidden="true"><Icon name={enabled ? "Check" : "Info"} size={15} /></span>
        <div><strong>{enabled ? "Ativadas neste aparelho" : permission === "denied" ? "Permissão bloqueada" : permission === "unsupported" ? "Indisponível neste navegador" : "Ainda não ativadas"}</strong><small>{enabled ? "O acesso pode ser removido a qualquer momento." : "A permissão só será solicitada depois que você tocar em ativar."}</small></div>
      </div>
      {message && <p className="device-notification-message" role="status" aria-live="polite">{message}</p>}
      <div className="device-notification-actions">
        {enabled ? <><button className="secondary-button" type="button" onClick={sendTest}>Enviar teste</button><button className="cancel-button" type="button" onClick={disableNotifications}>Desativar</button></> : <button className="primary-button" type="button" onClick={enableNotifications} disabled={permission === "unsupported"}><Icon name="Bell" size={16} /> Ativar notificações</button>}
      </div>
      <small className="device-notification-note"><Icon name="ShieldCheck" size={13} /> O Meus Pilla não pede acesso aos seus contatos, fotos ou mensagens para enviar avisos.</small>
    </article>
  );
}
