import AuthForm from "@/components/AuthForm";
import { requestPasswordResetAction } from "@/app/auth/actions";

export default function ForgotPasswordPage() {
  return <AuthForm mode="forgot" title="Passwort zurücksetzen" submitLabel="Link senden" action={requestPasswordResetAction} />;
}
