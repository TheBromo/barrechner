import { expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", async (original) => {
  const { DatabaseError } = await original<typeof import("./db")>();
  const { testDatabase } = await import("../../test/database");
  return { ...await testDatabase(), DatabaseError };
});

import { query } from "./db";
import { authenticate, consumePasswordReset, createPasswordReset, createSession, createUser, deleteSession, deleteUser, findSessionUser, setPassword, validatePassword } from "./accounts";

it("signs in with the right password only", async () => {
  const user = await createUser("anna@example.ch", "festzelt-2026");
  expect(await authenticate("anna@example.ch", "festzelt-2026")).toEqual(user);
  expect(await authenticate("anna@example.ch", "falsch-2026")).toBeNull();
  expect(await authenticate("niemand@example.ch", "festzelt-2026")).toBeNull();
  await expect(createUser("anna@example.ch", "festzelt-2026")).rejects.toThrow("bereits ein Konto");
});

it("accepts password hashes created by Supabase Auth", async () => {
  // Supabase stores bcrypt with the $2a$ prefix.
  const { default: bcrypt } = await import("bcryptjs");
  const hash = (await bcrypt.hash("supabase-passwort", 10)).replace("$2b$", "$2a$");
  await query("insert into users(email, password_hash) values('alt@example.ch', $1)", [hash]);
  expect(await authenticate("alt@example.ch", "supabase-passwort")).toMatchObject({ email: "alt@example.ch" });
});

it("ends sessions on sign-out, expiry and account deletion", async () => {
  const user = await createUser("beat@example.ch", "festzelt-2026");
  const [first, second, third] = [await createSession(user.id), await createSession(user.id), await createSession(user.id)];
  expect(await findSessionUser(first)).toEqual(user);
  await deleteSession(first);
  expect(await findSessionUser(first)).toBeNull();
  await query("update sessions set expires_at = now() where user_id = $1 and token_hash = (select min(token_hash) from sessions where user_id = $1)", [user.id]);
  const alive = [await findSessionUser(second), await findSessionUser(third)].filter(Boolean);
  expect(alive).toHaveLength(1);
  await deleteUser(user.id);
  expect(await findSessionUser(second) ?? await findSessionUser(third)).toBeNull();
});

it("resets a password once and signs out everywhere", async () => {
  const user = await createUser("carla@example.ch", "festzelt-2026");
  const session = await createSession(user.id);
  expect(await createPasswordReset("niemand@example.ch")).toBeNull();
  const token = (await createPasswordReset("carla@example.ch"))!;
  expect(await consumePasswordReset(token)).toBe(user.id);
  expect(await consumePasswordReset(token)).toBeNull();
  await setPassword(user.id, "neues-passwort");
  expect(await findSessionUser(session)).toBeNull();
  expect(await authenticate("carla@example.ch", "festzelt-2026")).toBeNull();
  expect(await authenticate("carla@example.ch", "neues-passwort")).toEqual(user);

  const expired = (await createPasswordReset("carla@example.ch"))!;
  await query("update password_resets set expires_at = now()");
  expect(await consumePasswordReset(expired)).toBeNull();
});

it("rejects passwords bcrypt would cut off", () => {
  expect(() => validatePassword("kurz")).toThrow("mindestens 8");
  expect(() => validatePassword("ü".repeat(37))).toThrow("zu lang");
});
