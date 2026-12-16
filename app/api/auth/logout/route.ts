import {
  clearSessionCookie,
  readCookie,
  sameOrigin,
  SESSION_COOKIE,
  sha256Hex,
} from "../../../../lib/auth-security";
import { authBindings, noStore } from "../shared";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return noStore({ error: "Origem inválida." }, { status: 403 });
  const token = readCookie(request.headers.get("cookie"), SESSION_COOKIE);
  if (token && /^[0-9a-f]{64}$/i.test(token)) {
    await authBindings().DB.prepare(
      "DELETE FROM auth_sessions WHERE token_hash = ?",
    ).bind(await sha256Hex(token)).run();
  }
  const response = noStore({
    signedOut: true,
    platformSignOutUrl: "/signout-with-chatgpt?return_to=%2Fentrar",
  });
  response.headers.append("set-cookie", clearSessionCookie());
  response.headers.set("clear-site-data", "\"cache\"");
  return response;
}
