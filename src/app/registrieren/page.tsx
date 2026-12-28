import { redirect } from "next/navigation";

/** Redirects old links to the start page, where accounts are created now. */
export default function RegisterPage() {
  redirect("/");
}
