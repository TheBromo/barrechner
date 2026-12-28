import { redirect } from "next/navigation";
import BarEditor from "@/components/BarEditor";
import { getOwnedBar } from "@/lib/data";

/** Editor for one bar. Archived bars lead back to the list of bars. */
export default async function EditBarPage({ params }: { params: Promise<{ barId: string }> }) {
  const { barId } = await params;
  const { slug, status, config, published } = await getOwnedBar(barId);
  if (status === "archived") redirect("/dashboard/bars");
  return <BarEditor key={barId} barId={barId} slug={slug} initial={config} published={published} />;
}
