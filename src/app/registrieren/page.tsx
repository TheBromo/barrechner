import { redirect } from "next/navigation";

/** Accounts are created on the start page, after choosing the menu. Kept for old links. */
export default function RegisterPage() {
  redirect("/");
}
