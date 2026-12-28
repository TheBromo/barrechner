import type { BarConfig } from "./types";

export const MAX_ASSET_BYTES = 4 * 1024 * 1024;

/** All image URLs a bar configuration displays. */
export function configImageUrls(config: Pick<BarConfig, "logoUrl" | "categories">): string[] {
  return [config.logoUrl, ...config.categories.map((category) => category.image)].filter(Boolean);
}

export type AssetRow = { id: string; bar_id: string; public_url: string };
export type BarConfigs = { bar_id: string; config: unknown };

/** Assets no draft or currently published revision of their bar refers to. */
export function unreferencedAssets(assets: AssetRow[], configs: BarConfigs[]): AssetRow[] {
  const referenced = new Set<string>();
  for (const { bar_id, config } of configs) {
    if (!config || typeof config !== "object") continue;
    const value = config as Partial<BarConfig>;
    const urls = [value.logoUrl, ...(Array.isArray(value.categories) ? value.categories.map((category) => category?.image) : [])];
    for (const url of urls) if (typeof url === "string" && url) referenced.add(`${bar_id}\n${url}`);
  }
  return assets.filter((asset) => !referenced.has(`${asset.bar_id}\n${asset.public_url}`));
}
