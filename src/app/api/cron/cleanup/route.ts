import { NextResponse, type NextRequest } from "next/server";
import { barListings, expiredBarImages, purgeExpiredData } from "@/lib/bars";
import { logError } from "@/lib/log";
import { reportBars } from "@/lib/report";
import { deleteFiles, removeOrphanedAssets, removeStaleImports } from "@/lib/storage";

export async function GET(request: NextRequest) {
  const expected = process.env.CRON_SECRET;
  if (!expected || request.headers.get("authorization") !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const expired = await expiredBarImages();
    await deleteFiles(expired);
    const removedImports = await removeStaleImports();
    await purgeExpiredData();
    const removedOrphans = await removeOrphanedAssets();
    reportBars(await barListings());
    return NextResponse.json({ ok: true, removedAssets: expired.length, removedOrphans, removedImports });
  } catch (error) {
    logError("cleanup.failed", error);
    return NextResponse.json({ error: "Cleanup failed" }, { status: 500 });
  }
}
