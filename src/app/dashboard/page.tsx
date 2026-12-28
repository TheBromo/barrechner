import { redirect } from "next/navigation";
import { listOwnedBars } from "@/lib/data";

/** Most owners have one bar, so signing in opens it directly. */
export default async function DashboardPage() {
  const bars = await listOwnedBars();
  const active = bars.filter((bar) => bar.status === "active");
  if (bars.length === 0) redirect("/dashboard/bars/neu");
  redirect(active.length === 1 ? `/dashboard/bars/${active[0].id}` : "/dashboard/bars");
}
