import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Makes sure that only signed-in owners can open the pages below `/dashboard`. */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return children;
}
