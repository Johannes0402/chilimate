import { sql } from "./db";
import { newId } from "./ids";

export const MAX_FAILED_LOGINS = 5;

export async function recordFailedLogin(userId: string) {
  const rows = await sql<{
    failed_login_count: number;
    locked_at: string | null;
  }>(
    `update users
     set failed_login_count = failed_login_count + 1,
         locked_at = case
           when failed_login_count + 1 >= $2 then coalesce(locked_at, now())
           else locked_at
         end
     where id = $1
     returning failed_login_count, locked_at`,
    [userId, MAX_FAILED_LOGINS],
  );
  return rows[0] ?? null;
}

export async function clearFailedLogins(userId: string) {
  await sql(
    `update users
     set failed_login_count = 0, locked_at = null
     where id = $1`,
    [userId],
  );
}

export async function unlockUser(userId: string) {
  await clearFailedLogins(userId);
}

export async function requestPasswordReset(email: string) {
  const users = await sql<{ id: string; email: string; active: boolean }>(
    `select id, email, active from users where lower(email) = lower($1) limit 1`,
    [email],
  );
  const user = users[0];
  if (!user || !user.active) {
    return { created: false as const };
  }

  const pending = await sql<{ id: string }>(
    `select id from password_reset_requests
     where user_id = $1 and status = 'pending'
     limit 1`,
    [user.id],
  );
  if (pending[0]) {
    return { created: false as const, alreadyPending: true as const };
  }

  await sql(
    `insert into password_reset_requests (id, user_id, email, status)
     values ($1, $2, $3, 'pending')`,
    [newId(), user.id, user.email],
  );
  return { created: true as const };
}

export async function listPendingPasswordResets() {
  return sql<{
    id: string;
    user_id: string;
    email: string;
    status: "pending" | "approved" | "rejected";
    note: string;
    reviewed_by: string | null;
    reviewed_at: string | null;
    created_at: string;
    name: string;
  }>(
    `select r.id, r.user_id, r.email, r.status, r.note, r.reviewed_by,
            r.reviewed_at, r.created_at, u.name
     from password_reset_requests r
     join users u on u.id = r.user_id
     where r.status = 'pending'
     order by r.created_at`,
  );
}
