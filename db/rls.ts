/**
 * The only ways user-facing code reaches the database.
 *
 * withUser: runs the callback in a transaction as role `app_server` with the user's JWT
 * claims, so every query is subject to RLS exactly as for that user.
 *
 * withAdmin: verifies the admin role, runs the callback with owner rights (bypassing RLS)
 * and writes admin_audit_log in the same transaction, so an admin action without an
 * audit entry cannot be committed.
 */
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb, type Tx } from "./client";
import { adminAuditLog, profiles } from "./schema";

export type { Tx };

export type SessionUser = { id: string };

export class ForbiddenError extends Error {
  constructor(message = "forbidden") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export async function withUser<T>(user: SessionUser, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const claims = JSON.stringify({ sub: user.id, role: "authenticated" });
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`select set_config('request.jwt.claims', ${claims}, true)`);
    await tx.execute(sql`set local role app_server`);
    return fn(tx);
  });
}

export type AdminAction = {
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
};

export async function withAdmin<T>(
  adminId: string,
  action: AdminAction,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return getDb().transaction(async (tx) => {
    const [admin] = await tx
      .select({ role: profiles.role })
      .from(profiles)
      .where(and(eq(profiles.id, adminId), isNull(profiles.deletedAt)));
    if (admin?.role !== "admin") throw new ForbiddenError("not_admin");

    // Lets SQL that uses auth.uid() (e.g. views) see the acting admin.
    const claims = JSON.stringify({ sub: adminId, role: "authenticated" });
    await tx.execute(sql`select set_config('request.jwt.claims', ${claims}, true)`);

    const result = await fn(tx);
    await tx.insert(adminAuditLog).values({
      adminId,
      action: action.action,
      targetType: action.targetType,
      targetId: action.targetId ?? null,
      details: action.details ?? {},
    });
    return result;
  });
}
