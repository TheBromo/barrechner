import SetupFlow from "@/components/SetupFlow";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Start page. The setup of a new bar begins here, even without an account. */
export default async function HomePage() {
  // The start page must open even if the database is not available.
  const user = await currentUser().catch(() => null);
  return <SetupFlow signedIn={Boolean(user)} landing />;
}
