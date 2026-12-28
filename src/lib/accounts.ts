import "server-only";
import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { DatabaseError, query, transaction } from "@/lib/db";

export type User = { id: string; email: string };

export const SESSION_DAYS = 90;
const RESET_MINUTES = 60;
const BCRYPT_ROUNDS = 10;
/** Compared when no account exists, so response times do not reveal which addresses are registered. */
const DUMMY_HASH = bcrypt.hash(randomBytes(16).toString("hex"), BCRYPT_ROUNDS);

const newToken = () => randomBytes(32).toString("base64url");
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function validateEmail(input: unknown): string {
  const email = String(input ?? "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) throw new Error("Bitte eine gültige E-Mail-Adresse eingeben.");
  return email;
}

export function validatePassword(input: unknown): string {
  const password = String(input ?? "");
  if (password.length < 8) throw new Error("Das Passwort muss mindestens 8 Zeichen lang sein.");
  // bcrypt ignores everything after 72 bytes.
  if (Buffer.byteLength(password) > 72) throw new Error("Das Passwort ist zu lang.");
  return password;
}

export async function createUser(email: string, password: string): Promise<User> {
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  try {
    const [user] = await query<User>("insert into users(email, password_hash) values($1, $2) returning id, email", [email, hash]);
    return user;
  } catch (error) {
    if (error instanceof DatabaseError && error.constraint === "users_email_key") {
      throw new Error("Für diese E-Mail-Adresse besteht bereits ein Konto.");
    }
    throw error;
  }
}

export async function authenticate(email: string, password: string): Promise<User | null> {
  const [row] = await query<User & { password_hash: string }>("select id, email, password_hash from users where email = $1", [email]);
  const matches = await bcrypt.compare(password, row?.password_hash ?? await DUMMY_HASH);
  return row && matches ? { id: row.id, email: row.email } : null;
}

export async function createSession(userId: string): Promise<string> {
  const token = newToken();
  await query("insert into sessions(token_hash, user_id, expires_at) values($1, $2, now() + make_interval(days => $3))", [hashToken(token), userId, SESSION_DAYS]);
  return token;
}

export async function findSessionUser(token: string): Promise<User | null> {
  const [user] = await query<User>(
    "select users.id, email from sessions join users on users.id = user_id where token_hash = $1 and expires_at > now()",
    [hashToken(token)],
  );
  return user ?? null;
}

export async function deleteSession(token: string) {
  await query("delete from sessions where token_hash = $1", [hashToken(token)]);
}

/** Changes the password and signs the user out everywhere. */
export async function setPassword(userId: string, password: string) {
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  await transaction(async (run) => {
    await run("update users set password_hash = $2 where id = $1", [userId, hash]);
    await run("delete from sessions where user_id = $1", [userId]);
    await run("delete from password_resets where user_id = $1", [userId]);
  });
}

/** Returns a single-use token, or null when no account has this address. */
export async function createPasswordReset(email: string): Promise<string | null> {
  const token = newToken();
  const rows = await query(
    `insert into password_resets(token_hash, user_id, expires_at)
     select $1, id, now() + make_interval(mins => $3) from users where email = $2 returning user_id`,
    [hashToken(token), email, RESET_MINUTES],
  );
  return rows.length ? token : null;
}

export async function consumePasswordReset(token: string): Promise<string | null> {
  const [row] = await query<{ user_id: string }>("delete from password_resets where token_hash = $1 and expires_at > now() returning user_id", [hashToken(token)]);
  return row?.user_id ?? null;
}

export async function deleteUser(userId: string) {
  await query("delete from users where id = $1", [userId]);
}
