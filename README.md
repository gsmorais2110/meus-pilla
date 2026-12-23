# Meus Pilla

Sistema pessoal para centralizar movimentações, cartões, contas recorrentes,
metas e lançamentos enviados pelo Telegram. Construído com
[vinext](https://github.com/cloudflare/vinext), Cloudflare D1, R2 e Drizzle.

## Prerequisites

- Node.js `>=22.13.0`

## Quick Start

```bash
npm install
npm run dev
npm run build
```

O projeto não usa `wrangler.jsonc`.

## Included Shape

- edit site code under `app/`
- `.openai/hosting.json` declares optional Sites D1 and R2 bindings
- `vite.config.ts` simulates declared bindings for local development
- `db/schema.ts` starts intentionally empty
- `examples/d1/` contains an optional D1 example surface
- `drizzle.config.ts` supports local migration generation when needed

## Workspace Auth Headers

OpenAI workspace sites can read the current user's email from
`oai-authenticated-user-email`.

SIWC-authenticated workspace sites may also receive
`oai-authenticated-user-full-name` when the user's SIWC profile has a non-empty
`name` claim. The full-name value is percent-encoded UTF-8 and is accompanied by
`oai-authenticated-user-full-name-encoding: percent-encoded-utf-8`.

Treat the full name as optional and fall back to email when it is absent:

```tsx
import { headers } from "next/headers";

export default async function Home() {
  const requestHeaders = await headers();
  const email = requestHeaders.get("oai-authenticated-user-email");
  const encodedFullName = requestHeaders.get("oai-authenticated-user-full-name");
  const fullName =
    encodedFullName &&
    requestHeaders.get("oai-authenticated-user-full-name-encoding") ===
      "percent-encoded-utf-8"
      ? decodeURIComponent(encodedFullName)
      : null;

  const displayName = fullName ?? email;
  // ...
}
```

## Optional Dispatch-Owned ChatGPT Sign-In

Import the ready-to-use helpers from `app/chatgpt-auth.ts` when the site needs
optional or required ChatGPT sign-in:

- Use `getChatGPTUser()` for optional signed-in UI.
- Use `requireChatGPTUser(returnTo)` for server-rendered pages that should send
  anonymous visitors through Sign in with ChatGPT.
- Use `chatGPTSignInPath(returnTo)` and `chatGPTSignOutPath(returnTo)` for
  browser links or actions.
- Pass a same-origin relative `returnTo` path for the destination after sign-in
  or sign-out. The helper validates and safely encodes it.
- Mark protected pages with `export const dynamic = "force-dynamic"` because
  they depend on per-request identity headers.

Dispatch owns `/signin-with-chatgpt`, `/signout-with-chatgpt`, `/callback`, the
OAuth cookies, and identity header injection. Do not implement app routes for
those reserved paths. Routes that do not import and call the helper remain
anonymous-compatible.

SIWC establishes identity only; it does not prove workspace membership. Use the
Sites hosting platform's access policy controls for workspace-wide restrictions,
or enforce explicit server-side membership or allowlist checks.

Use SIWC for account pages, user-specific dashboards, saved records, and write
actions tied to the current ChatGPT user. Leave public content anonymous.

## Useful Commands

- `npm run dev`: start local development
- `npm run build`: verify the vinext build output
- `npm test`: compila o Meus Pilla e valida a renderização
- `npm run db:generate`: generate Drizzle migrations after schema changes

## Learn More

- [vinext Documentation](https://github.com/cloudflare/vinext)
- [Drizzle D1 Guide](https://orm.drizzle.team/docs/get-started/d1-new)

## Configuração local

1. Copie `.env.example` para `.env` e preencha os valores do bot do
   Telegram (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` e
   `TELEGRAM_WEBHOOK_SECRET`). Nunca commite o `.env`.
2. Copie `.openai/hosting.json.example` para `.openai/hosting.json` e
   informe o `project_id` do seu projeto. O arquivo real fica fora do Git.
3. Rode `npm install` e `npm run dev`.

## Segurança (antes de publicar)

- **Cadastro de senha exige e-mail confirmado:** a conta por senha só é
  criada para o mesmo e-mail confirmado no login da plataforma (ChatGPT).
  Contas já existentes continuam entrando normalmente.
- **`TRUST_PLATFORM_IDENTITY_HEADERS=true`** só pode ser definido se o app
  for acessível exclusivamente pela plataforma (OpenAI Sites), que
  sobrescreve os cabeçalhos `oai-authenticated-*`. Se o Worker também
  responder direto (outro domínio/`workers.dev`), não defina: sem a
  variável, vale só a sessão própria por senha e o cadastro fica bloqueado.
- **`ADMIN_EMAILS`** lista quem pode reconfigurar o bot global do Telegram.
  Sem a variável, ninguém reconfigura; gerar código de vínculo continua
  funcionando para todos.
- **Painel compartilhado:** quem entra por convite começa como somente
  leitura. O responsável libera a edição em Integrações. Membros antigos
  mantêm a permissão que já tinham.
- **Código de vínculo do Telegram:** válido por 10 minutos, com no máximo
  5 tentativas erradas por conversa a cada 15 minutos.
