import { redirect } from "next/navigation";
import { listOwnedBars } from "@/lib/data";

/**
 * Sends the owner to the right page after signing in.
 *
 * Owners without a bar go to the setup and owners with one active bar go to its editor. Everyone else
 * goes to the list of bars.
 */
export default async function DashboardPage() {
  const bars = await listOwnedBars();
  const active = bars.filter((bar) => bar.status === "active");
  if (bars.length === 0) redirect("/dashboard/bars/neu");
  redirect(active.length === 1 ? `/dashboard/bars/${active[0].id}` : "/dashboard/bars");
}
