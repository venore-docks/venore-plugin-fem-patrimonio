import "server-only";
import { requireSector } from "../../shared/access";
import { parseAssetFilter } from "../../shared/links";
import { cleanText } from "../../shared/rules/text";
import { listAssets, type ListAssetsResult } from "./service";

export async function listAssetsHandler(input: { sector: string; search?: string; locationId?: string; filter?: string }): Promise<ListAssetsResult> {
  const access = await requireSector({ slug: input.sector }, "viewAssets");
  if (!access.success) return access;
  return listAssets(access.data, { search: cleanText(input.search, 80), locationId: cleanText(input.locationId, 60), filter: parseAssetFilter(input.filter) });
}
