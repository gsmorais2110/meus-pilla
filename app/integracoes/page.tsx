import { requireChatGPTUser } from "../chatgpt-auth";
import { SharedProfilesPanel } from "./shared-profiles-panel";
import { TelegramLinkPanel } from "./telegram-link-panel";
import { DeviceNotifications } from "./device-notifications";

export const dynamic = "force-dynamic";

export default async function IntegrationsPage() {
  const user = await requireChatGPTUser("/integracoes");
  return (
    <main className="integration-page">
      <a className="integration-brand" href="/"><span className="brand-mark"><img src="/meus-pilla-logo.png" alt="" /></span><strong>Meus Pilla</strong></a>
      <section className="integration-shell">
        <div className="integration-intro">
          <p className="section-kicker">CONFIGURAÇÕES</p>
          <h1>Integrações do Meus Pilla</h1>
          <p>Gerencie aqui a conexão do Telegram. Depois de conectar uma conversa privada, você poderá registrar lançamentos automaticamente.</p>
          <div className="message-examples">
            <span>“Compra”, “comprei”, “gastei”, “quero comprar” ou “vou comprar”</span>
            <span>“Gastei 89,90 no mercado”</span>
            <span>“Recebi 500 de freelance”</span>
            <span>“Cartão 1200 celular em 10x juros 1,2%”</span>
            <span>“Recorrente 99 academia dia 10”</span>
          </div>
        </div>
        <div className="integration-column">
          <DeviceNotifications />
          <article className="android-download-card">
            <div className="android-download-icon"><img src="/meus-pilla-logo.png" alt="" /></div>
            <div>
              <p className="section-kicker">APLICATIVO ANDROID</p>
              <h2>Leve o Meus Pilla com você</h2>
              <p>Baixe o aplicativo Android. A próxima atualização do arquivo usará exclusivamente o domínio meuspilla.online.</p>
            </div>
            <a className="primary-button android-download-button" href="/downloads/meus-pilla.apk" download="Meus-Pilla.apk">Baixar APK</a>
            <small>Android 6 ou superior · versão 1.0.0</small>
          </article>
          <article className="app-help-card">
            <div className="app-help-heading">
              <span className="app-help-icon">iOS</span>
              <div><p className="section-kicker">IPHONE E IPAD</p><h2>Instale sem usar a App Store</h2><p>O Meus Pilla pode ficar na tela inicial e abrir como um aplicativo.</p></div>
            </div>
            <ol>
              <li><b>1</b><span>Abra <strong>meuspilla.online</strong> no Safari.</span></li>
              <li><b>2</b><span>Toque em <strong>Compartilhar</strong>, o quadrado com seta para cima.</span></li>
              <li><b>3</b><span>Escolha <strong>Adicionar à Tela de Início</strong>.</span></li>
              <li><b>4</b><span>Confirme em <strong>Adicionar</strong> e abra pelo novo ícone.</span></li>
            </ol>
            <a className="secondary-button app-help-link" href="/?tutorial=iphone">Ver tutorial completo do iPhone</a>
          </article>
          <article className="tutorial-access-card">
            <div><p className="section-kicker">CENTRAL DE AJUDA</p><h2>Tutoriais por funcionalidade</h2><p>Veja instruções detalhadas sobre movimentações, cartões, recorrentes, metas, Telegram e segurança.</p></div>
            <a className="primary-button" href="/?tutorial=all">Abrir todos os tutoriais</a>
          </article>
          <SharedProfilesPanel userName={user.displayName} />
          <TelegramLinkPanel userName={user.displayName} />
        </div>
      </section>
    </main>
  );
}
