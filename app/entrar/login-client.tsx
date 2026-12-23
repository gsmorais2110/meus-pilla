"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Icon } from "../icons";
import { SaveButtonContent, shakeElement, shakeField, wait, type SavePhase } from "../button-feedback";
import styles from "./login.module.css";

type Mode = "login" | "register" | "recover";

function safeReturnTo() {
  if (typeof window === "undefined") return "/";
  const value = new URLSearchParams(window.location.search).get("return_to") || "/";
  return value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

export function LoginClient() {
  const searchParams = useSearchParams();
  const requestedMode = searchParams.get("mode");
  const routeMode: Mode = requestedMode === "cadastro" ? "register" : requestedMode === "recuperar" ? "recover" : "login";
  const [selectedMode, setSelectedMode] = useState<Mode | null>(null);
  const mode = selectedMode ?? routeMode;
  const [submitting, setSubmitting] = useState(false);
  const [savePhase, setSavePhase] = useState<SavePhase>("idle");
  const authCardRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [verifiedEmail, setVerifiedEmail] = useState("");

  const passwordChecks = useMemo(() => [
    { label: "12 caracteres", ok: password.length >= 12 },
    { label: "Maiúscula e minúscula", ok: /[a-z]/.test(password) && /[A-Z]/.test(password) },
    { label: "Número", ok: /\d/.test(password) },
    { label: "Símbolo", ok: /[^A-Za-z0-9]/.test(password) },
  ], [password]);

  const chatGPTUrl = `/signin-with-chatgpt?return_to=${encodeURIComponent(safeReturnTo())}`;
  const chatGPTRegisterUrl = `/signin-with-chatgpt?return_to=${encodeURIComponent("/entrar?mode=cadastro")}`;

  useEffect(() => {
    if (mode !== "register") return;
    let cancelled = false;
    fetch("/api/auth/status", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((payload: { platformVerification?: { email?: string } | null } | null) => {
        if (!cancelled) setVerifiedEmail(payload?.platformVerification?.email || "");
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [mode]);

  function changeMode(nextMode: Mode) {
    setSelectedMode(nextMode);
    setError("");
    setMessage("");
    setPassword("");
    setRecoveryCode("");
    const params = new URLSearchParams(window.location.search);
    if (nextMode === "login") params.delete("mode");
    else params.set("mode", nextMode === "register" ? "cadastro" : "recuperar");
    window.history.replaceState(null, "", `${window.location.pathname}${params.size ? `?${params}` : ""}`);
  }

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setSavePhase("saving");
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Não foi possível entrar.");
      setSavePhase("saved");
      await wait(650);
      window.location.assign(safeReturnTo());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível entrar.");
      shakeElement(authCardRef.current);
      setSavePhase("idle");
      setSubmitting(false);
    }
  }

  async function submitProtectedPassword(event: FormEvent<HTMLFormElement>, action: "register" | "recover") {
    event.preventDefault();
    if (submitting) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    if (form.get("password") !== form.get("confirmation")) {
      setError("As senhas não coincidem. Confira a confirmação e tente de novo.");
      shakeField(formElement, "confirmation");
      return;
    }
    setSubmitting(true);
    setSavePhase("saving");
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/auth/${action}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: form.get("email"),
          displayName: form.get("displayName"),
          recoveryCode: form.get("recoveryCode"),
          password: form.get("password"),
          confirmation: form.get("confirmation"),
        }),
      });
      const result = await response.json() as { error?: string; message?: string; recoveryCode?: string };
      if (!response.ok) throw new Error(result.error || "Não foi possível salvar sua senha.");
      setSavePhase("saved");
      await wait(650);
      setMessage(result.message || "Acesso criado. Guarde seu código de recuperação.");
      setRecoveryCode(result.recoveryCode || "");
      setPassword("");
      setSavePhase("idle");
      setSubmitting(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível salvar sua senha.");
      shakeElement(authCardRef.current);
      setSavePhase("idle");
      setSubmitting(false);
    }
  }

  return (
    <main className={styles.page}>
      <section className={styles.intro}>
        <Link className={styles.brand} href="/"><img src="/meus-pilla-logo.png" alt="" /><span>Meus <b>Pilla</b></span></Link>
        <div className={styles.introCopy}>
          <h1>Entre com segurança. Continue no controle.</h1>
          <p>Seu acesso protege movimentações, cartões, metas, comprovantes e integrações em um único perfil.</p>
          <div className={styles.securityList}>
            <span><Icon name="ShieldCheck" size={18} /><b>Senha protegida</b><small>Nunca armazenada em texto legível</small></span>
            <span><Icon name="LockKeyhole" size={18} /><b>Sessão privada</b><small>Cookie seguro e inacessível ao navegador</small></span>
            <span><Icon name="Check" size={18} /><b>E-mail confirmado</b><small>Verificação pela sua conta ChatGPT</small></span>
          </div>
        </div>
        <small className={styles.introFoot}>Proteção em camadas para suas informações financeiras.</small>
      </section>

      <section className={styles.authArea}>
        <div className={styles.authCard} ref={authCardRef}>
          <div className={styles.mobileBrand}><img src="/meus-pilla-logo.png" alt="" /><strong>Meus Pilla</strong></div>
          <div className={styles.tabs} role="tablist" aria-label="Formas de acesso">
            <button className={mode === "login" ? styles.activeTab : ""} type="button" onClick={() => changeMode("login")}>Entrar</button>
            <button className={mode === "register" ? styles.activeTab : ""} type="button" onClick={() => changeMode("register")}>Criar conta</button>
            <button className={mode === "recover" ? styles.activeTab : ""} type="button" onClick={() => changeMode("recover")}>Recuperar</button>
          </div>

          {message && <div className={styles.success}><Icon name="Check" size={16} />{message}</div>}
          {error && <div className={styles.error}><Icon name="TriangleAlert" size={16} />{error}</div>}
          {recoveryCode && (
            <div className={styles.verifyBox}>
              <span><Icon name="ShieldCheck" size={22} /></span>
              <h3>Guarde seu código de recuperação</h3>
              <p>Ele será necessário caso você esqueça a senha. Por segurança, este código aparece somente agora.</p>
              <strong className={styles.recoveryCode}>{recoveryCode}</strong>
              <button className={styles.primary} type="button" onClick={() => changeMode("login")}>Já guardei, entrar</button>
            </div>
          )}

          {mode === "login" && !recoveryCode && (
            <>
              <header><span className={styles.cardIcon}><Icon name="LockKeyhole" size={21} /></span><h2>Bem-vindo de volta</h2><p>Use sua senha ou continue com o ChatGPT.</p></header>
              <form onSubmit={submitLogin}>
                <label><span>E-mail</span><input name="email" type="email" required autoComplete="email" placeholder="voce@exemplo.com" /></label>
                <label><span>Senha</span><div className={styles.passwordInput}><input name="password" type={showPassword ? "text" : "password"} required autoComplete="current-password" maxLength={128} placeholder="Sua senha" /><button type="button" onClick={() => setShowPassword((current) => !current)}>{showPassword ? "Ocultar" : "Mostrar"}</button></div></label>
                <button className={`${styles.primary} ${savePhase === "saving" ? styles.saving : savePhase === "saved" ? styles.saved : ""}`} type="submit" disabled={submitting} aria-live="polite"><SaveButtonContent phase={savePhase} idle="Entrar com senha" saving="Entrando…" saved="✓ Entrou" /></button>
              </form>
              <div className={styles.divider}><span>ou</span></div>
              <a className={styles.chatgptButton} href={chatGPTUrl}><span className={styles.openAiMark}>◉</span>Continuar com ChatGPT</a>
              <button className={styles.textButton} type="button" onClick={() => changeMode("recover")}>Esqueci minha senha</button>
            </>
          )}

          {(mode === "register" || mode === "recover") && !recoveryCode && (
            <>
              <header>
                <span className={styles.cardIcon}><Icon name={mode === "register" ? "ShieldCheck" : "RefreshCw"} size={21} /></span>
                <h2>{mode === "register" ? "Crie seu acesso por senha" : "Recupere sua senha"}</h2>
                <p>{mode === "register" ? "Primeiro confirme que o e-mail é seu com o ChatGPT. Depois crie a senha para o mesmo e-mail." : "Use seu código de recuperação e defina uma nova senha."}</p>
              </header>

                {mode === "register" && (verifiedEmail ? (
                  <div className={styles.success}><Icon name="Check" size={16} />E-mail confirmado: {verifiedEmail}. Crie a senha para ele.</div>
                ) : (
                  <>
                    <a className={styles.chatgptButton} href={chatGPTRegisterUrl}><span className={styles.openAiMark}>◉</span>Confirmar e-mail com ChatGPT</a>
                    <div className={styles.divider}><span>depois</span></div>
                  </>
                ))}
                <form onSubmit={(event) => submitProtectedPassword(event, mode)}>
                  <label><span>E-mail</span><input key={verifiedEmail || "email"} name="email" type="email" required autoComplete="email" placeholder="voce@exemplo.com" defaultValue={mode === "register" ? verifiedEmail : undefined} /></label>
                  {mode === "register" && <label><span>Seu nome</span><input name="displayName" required maxLength={100} autoComplete="name" /></label>}
                  {mode === "recover" && <label><span>Código de recuperação</span><input name="recoveryCode" required autoComplete="off" placeholder="XXXX-XXXX-XXXX-XXXX" /></label>}
                  <label><span>{mode === "register" ? "Crie uma senha" : "Nova senha"}</span><div className={styles.passwordInput}><input name="password" value={password} onChange={(event) => setPassword(event.target.value)} type={showPassword ? "text" : "password"} required autoComplete="new-password" maxLength={128} /><button type="button" onClick={() => setShowPassword((current) => !current)}>{showPassword ? "Ocultar" : "Mostrar"}</button></div></label>
                  <div className={styles.passwordChecks}>{passwordChecks.map((check) => <span className={check.ok ? styles.checkOk : ""} key={check.label}><Icon name={check.ok ? "Check" : "Info"} size={11} />{check.label}</span>)}</div>
                  <label><span>Confirme a senha</span><input name="confirmation" type={showPassword ? "text" : "password"} required autoComplete="new-password" maxLength={128} /></label>
                  <button className={`${styles.primary} ${savePhase === "saving" ? styles.saving : savePhase === "saved" ? styles.saved : ""}`} type="submit" disabled={submitting || passwordChecks.some((check) => !check.ok)} aria-live="polite"><SaveButtonContent phase={savePhase} idle={mode === "register" ? "Criar acesso seguro" : "Atualizar senha"} saving="Protegendo…" saved="✓ Salvo" /></button>
                </form>
            </>
          )}

          <p className={styles.privacy}><Icon name="ShieldCheck" size={13} /> Seus dados financeiros permanecem separados por usuário.</p>
        </div>
      </section>
    </main>
  );
}
