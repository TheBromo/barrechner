import SetupFlow from "@/components/SetupFlow";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  // The start page has to work even when the database does not.
  const user = await currentUser().catch(() => null);
  return <SetupFlow signedIn={Boolean(user)} landing />;
}
