import { getChatGPTUser, getPlatformUser } from "../../../chatgpt-auth";
import { authBindings, noStore } from "../shared";

export async function GET() {
  const [user, platformUser] = await Promise.all([
    getChatGPTUser(),
    getPlatformUser(),
  ]);
  const verifiedEmail = platformUser?.email ?? null;
  const account = verifiedEmail
    ? await authBindings().DB.prepare(
      "SELECT email FROM auth_accounts WHERE email = ? LIMIT 1",
    ).bind(verifiedEmail).first<{ email: string }>()
    : null;
  return noStore({
    authenticated: Boolean(user),
    user: user ? { email: user.email, displayName: user.displayName, authMethod: user.authMethod ?? "chatgpt" } : null,
    platformVerification: platformUser ? { email: platformUser.email, displayName: platformUser.displayName } : null,
    passwordConfigured: Boolean(account),
  });
}
