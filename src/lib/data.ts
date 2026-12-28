import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { findOwnedBar, findPublicBar, listBars } from "@/lib/bars";

export async function listOwnedBars() {
  return listBars((await requireUser()).id);
}

export async function getOwnedBar(barId: string) {
  return await findOwnedBar((await requireUser()).id, barId) ?? notFound();
}

// Deduplicated per request: metadata and the page both need the same bar.
export const getPublicBar = cache(findPublicBar);
