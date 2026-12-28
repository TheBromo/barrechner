import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { updatePasswordAction } from "@/app/auth/actions";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Sets a new password, either with the link from an email or while signed in.
 *
 * Opening the link does not use it up. Some mail programs open links to check them, and the owner
 * could no longer use the link after that.
 */
export default async function NewPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  const resetToken = typeof token === "string" && token ? token : undefined;
  if (!resetToken && !await currentUser()) redirect("/passwort-vergessen");
  return <AuthForm mode="new-password" title="Neues Passwort" submitLabel="Passwort speichern" action={updatePasswordAction} resetToken={resetToken} />;
}
