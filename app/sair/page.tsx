"use client";

import { useEffect } from "react";

export default function SignOutPage() {
  useEffect(() => {
    fetch("/api/auth/logout", { method: "POST" })
      .then(async (response) => {
        const result = await response.json() as { platformSignOutUrl?: string };
        window.location.replace(result.platformSignOutUrl || "/entrar");
      })
      .catch(() => window.location.replace("/signout-with-chatgpt?return_to=%2Fentrar"));
  }, []);

  return (
    <main className="secure-gate secure-gate-animated signing-out">
      <section>
        <div className="secure-loader" aria-hidden="true"><span className="secure-gate-mark"><img src="/meus-pilla-logo.png" alt="" /></span><i /><i /><i /></div>
        <p className="section-kicker">MEUS PILLA PROTEGIDO</p>
        <h1>Até logo!</h1>
        <p>Estamos fechando os acessos por senha e ChatGPT neste dispositivo.</p>
        <div className="signout-dots" aria-label="Encerrando sessão"><span /><span /><span /></div>
      </section>
    </main>
  );
}
