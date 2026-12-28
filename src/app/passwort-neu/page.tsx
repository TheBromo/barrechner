import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { updatePasswordAction } from "@/app/auth/actions";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Opening an emailed link only shows the form, so mail scanners that fetch links cannot use it up. */
export default async function NewPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  const resetToken = typeof token === "string" && token ? token : undefined;
  if (!resetToken && !await currentUser()) redirect("/passwort-vergessen");
  return <AuthForm mode="new-password" title="Neues Passwort" subtitle="Wähle ein neues Passwort für dein Barrechner-Konto." submitLabel="Passwort speichern" action={updatePasswordAction} resetToken={resetToken} />;
}
