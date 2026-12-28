import Link from "next/link";
import MessagePage from "@/components/MessagePage";

export default function AccountDeletedPage() {
  return <MessagePage title="Konto gelöscht" text="Dein Konto und alle zugehörigen Daten wurden entfernt."><Link href="/" className="primary-button">Zur Startseite</Link></MessagePage>;
}
