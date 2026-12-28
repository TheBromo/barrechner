import Link from "next/link";
import DeleteAccountForm from "@/components/DeleteAccountForm";
import { Icon } from "@/components/ui";
import { DELETE_ACCOUNT_CONFIRMATION } from "@/lib/auth";

/** Deletes the account after the owner has confirmed it with their password. */
export default function DeleteAccountPage() {
  return (
    <div className="screen">
      <header className="top-bar"><Link href="/dashboard/bars" className="icon-button" aria-label="Zurück"><Icon name="back" /></Link></header>
      <main className="screen-body">
        <h1 className="screen-title">Konto löschen</h1>
        <p>Dein Konto, alle Bars und alle Bilder werden sofort gelöscht. Das lässt sich nicht rückgängig machen.</p>
        <DeleteAccountForm confirmation={DELETE_ACCOUNT_CONFIRMATION} />
      </main>
    </div>
  );
}
