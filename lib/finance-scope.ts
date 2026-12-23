export type FinanceRole = "owner" | "member" | "viewer";

export type FinanceScope = {
  financeEmail: string;
  groupId: string | null;
  role: FinanceRole | null;
};

export async function getFinanceScope(database: D1Database, userEmail: string): Promise<FinanceScope> {
  const membership = await database.prepare(
    `SELECT g.id AS groupId, g.owner_email AS ownerEmail, m.role
     FROM finance_group_members m
     INNER JOIN finance_groups g ON g.id = m.group_id
     WHERE m.user_email = ? LIMIT 1`,
  ).bind(userEmail).first<{ groupId: string; ownerEmail: string; role: FinanceRole }>();
  return membership
    ? { financeEmail: membership.ownerEmail, groupId: membership.groupId, role: membership.role }
    : { financeEmail: userEmail, groupId: null, role: null };
}

// Owners and members may write to the shared panel. Viewers (the role new
// invitees start with, until the owner enables editing) are read-only.
// Users outside any group write to their own panel.
export function canWriteFinance(scope: FinanceScope) {
  return scope.role !== "viewer";
}
