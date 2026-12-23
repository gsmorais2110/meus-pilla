import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";

type ProfileBindings = { DB: D1Database };

function database() {
  return (env as unknown as ProfileBindings).DB;
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function normalizeCode(value: unknown) {
  return typeof value === "string" ? value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 24) : "";
}

async function hashCode(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function newInviteCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const raw = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12)}`;
}

async function createInvite(groupId: string) {
  const code = newInviteCode();
  const inviteHash = await hashCode(normalizeCode(code));
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await database().prepare(
    "UPDATE finance_groups SET invite_hash = ?, invite_expires_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
  ).bind(inviteHash, expiresAt, groupId).run();
  return { code, expiresAt };
}

async function currentMembership(userEmail: string) {
  return database().prepare(
    `SELECT m.id AS memberId, m.group_id AS groupId, m.role, g.name, g.owner_email AS ownerEmail
     FROM finance_group_members m INNER JOIN finance_groups g ON g.id = m.group_id
     WHERE m.user_email = ? LIMIT 1`,
  ).bind(userEmail).first<{ memberId: number; groupId: string; role: "owner" | "member" | "viewer"; name: string; ownerEmail: string }>();
}

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  const membership = await currentMembership(user.email);
  if (!membership) return Response.json({ group: null }, { headers: { "cache-control": "no-store" } });
  const members = await database().prepare(
    `SELECT m.id, m.display_name AS displayName, m.role,
      CASE WHEN m.user_email = ? THEN 1 ELSE 0 END AS isCurrentUser,
      tl.telegram_username AS telegramUsername, tl.chat_id AS telegramChatId
     FROM finance_group_members m
     LEFT JOIN telegram_links tl ON tl.user_email = m.user_email
     WHERE m.group_id = ? ORDER BY CASE WHEN m.role = 'owner' THEN 0 ELSE 1 END, m.created_at ASC`,
  ).bind(user.email, membership.groupId).all<{
    id: number;
    displayName: string;
    role: "owner" | "member" | "viewer";
    isCurrentUser: number;
    telegramUsername: string | null;
    telegramChatId: string | null;
  }>();
  return Response.json({
    group: {
      id: membership.groupId,
      name: membership.name,
      role: membership.role,
      members: members.results.map((member) => ({
        id: member.id,
        displayName: member.displayName,
        role: member.role,
        isCurrentUser: Boolean(member.isCurrentUser),
        telegramLinked: Boolean(member.telegramChatId),
        telegramUsername: member.telegramUsername,
      })),
    },
  }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid origin" }, { status: 403 });
  const payload = await request.json().catch(() => null) as { action?: string; name?: string; code?: string; memberId?: number; role?: string } | null;
  const action = payload?.action;
  const membership = await currentMembership(user.email);

  if (action === "create_group") {
    if (membership) return Response.json({ error: "Already in a group" }, { status: 409 });
    const name = String(payload?.name ?? "Finanças compartilhadas").trim().slice(0, 80) || "Finanças compartilhadas";
    const groupId = crypto.randomUUID();
    await database().batch([
      database().prepare("INSERT INTO finance_groups (id, name, owner_email) VALUES (?, ?, ?)").bind(groupId, name, user.email),
      database().prepare(
        "INSERT INTO finance_group_members (group_id, user_email, display_name, role) VALUES (?, ?, ?, 'owner')",
      ).bind(groupId, user.email, user.displayName.slice(0, 120)),
    ]);
    const invite = await createInvite(groupId);
    return Response.json({ created: true, invite });
  }

  if (action === "generate_invite") {
    if (!membership || membership.role !== "owner") return Response.json({ error: "Owner required" }, { status: 403 });
    return Response.json({ invite: await createInvite(membership.groupId) });
  }

  if (action === "join_group") {
    if (membership) return Response.json({ error: "Leave the current group first" }, { status: 409 });
    const normalizedCode = normalizeCode(payload?.code);
    if (normalizedCode.length !== 16) return Response.json({ error: "Invalid invite" }, { status: 400 });
    const inviteHash = await hashCode(normalizedCode);
    const group = await database().prepare(
      "SELECT id, owner_email AS ownerEmail FROM finance_groups WHERE invite_hash = ? AND invite_expires_at > ? LIMIT 1",
    ).bind(inviteHash, new Date().toISOString()).first<{ id: string; ownerEmail: string }>();
    if (!group) return Response.json({ error: "Invite expired or invalid" }, { status: 404 });
    await database().batch([
      database().prepare(
        "INSERT INTO finance_group_members (group_id, user_email, display_name, role) VALUES (?, ?, ?, 'viewer')",
      ).bind(group.id, user.email, user.displayName.slice(0, 120)),
      database().prepare(
        "UPDATE finance_groups SET invite_hash = NULL, invite_expires_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      ).bind(group.id),
      database().prepare(
        "UPDATE telegram_entries SET user_email = ?, source_user_email = COALESCE(source_user_email, ?), source_name = COALESCE(source_name, ?) WHERE user_email = ? AND imported_at IS NULL",
      ).bind(group.ownerEmail, user.email, user.displayName.slice(0, 120), user.email),
      database().prepare("UPDATE telegram_purchase_flows SET user_email = ? WHERE user_email = ?").bind(group.ownerEmail, user.email),
    ]);
    return Response.json({ joined: true });
  }

  if (action === "remove_member") {
    if (!membership || membership.role !== "owner") return Response.json({ error: "Owner required" }, { status: 403 });
    const memberId = Number(payload?.memberId);
    if (!Number.isInteger(memberId) || memberId <= 0 || memberId === membership.memberId) {
      return Response.json({ error: "Invalid member" }, { status: 400 });
    }
    await database().prepare(
      "DELETE FROM finance_group_members WHERE id = ? AND group_id = ? AND role IN ('member', 'viewer')",
    ).bind(memberId, membership.groupId).run();
    return Response.json({ removed: true });
  }

  if (action === "set_member_role") {
    if (!membership || membership.role !== "owner") return Response.json({ error: "Owner required" }, { status: 403 });
    const memberId = Number(payload?.memberId);
    const role = payload?.role;
    if (!Number.isInteger(memberId) || memberId <= 0 || memberId === membership.memberId || (role !== "member" && role !== "viewer")) {
      return Response.json({ error: "Invalid member" }, { status: 400 });
    }
    await database().prepare(
      "UPDATE finance_group_members SET role = ? WHERE id = ? AND group_id = ? AND role IN ('member', 'viewer')",
    ).bind(role, memberId, membership.groupId).run();
    return Response.json({ updated: true, role });
  }

  if (action === "leave_group") {
    if (!membership || membership.role === "owner") return Response.json({ error: "Members only" }, { status: 403 });
    await database().prepare("DELETE FROM finance_group_members WHERE id = ? AND role IN ('member', 'viewer')").bind(membership.memberId).run();
    return Response.json({ left: true });
  }

  return Response.json({ error: "Unsupported action" }, { status: 400 });
}
