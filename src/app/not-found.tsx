import Link from "next/link";
import MessagePage from "@/components/MessagePage";

export default function NotFound() {
  return <MessagePage title="Seite nicht gefunden" text="Prüfe die eingegebene Webadresse."><Link href="/" className="primary-button">Zur Startseite</Link></MessagePage>;
}
