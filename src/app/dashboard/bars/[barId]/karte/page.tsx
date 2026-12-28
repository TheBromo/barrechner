import { redirect } from "next/navigation";
import MenuReimport from "@/components/MenuReimport";
import { getOwnedBar } from "@/lib/data";

/** Imports a new menu into a bar that already exists. */
export default async function ReimportPage({ params }: { params: Promise<{ barId: string }> }) {
  const { barId } = await params;
  const { status, config } = await getOwnedBar(barId);
  if (status === "archived") redirect("/dashboard/bars");
  return <MenuReimport barId={barId} config={config} />;
}
