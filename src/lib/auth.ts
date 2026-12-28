import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_DAYS, createSession, deleteSession, findSessionUser, type User } from "@/lib/accounts";

export const DELETE_ACCOUNT_CONFIRMATION = "LÖSCHEN";
const SESSION_COOKIE = "barrechner_session";

// Deduplicated per request: the dashboard layout and its pages all need the user.
export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? findSessionUser(token) : null;
});

export async function requireUser(): Promise<User> {
  return await currentUser() ?? redirect("/anmelden");
}

export async function startSession(userId: string) {
  const token = await createSession(userId);
  // No `domain`: the cookie must never reach the bars' subdomains.
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await deleteSession(token);
  store.delete(SESSION_COOKIE);
}
