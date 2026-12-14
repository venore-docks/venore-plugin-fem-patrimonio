import "server-only";
import { requireAccess } from "../../shared/access";
import { parseAssetFilter } from "../../shared/links";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { cleanText } from "../../shared/rules/text";
import { listAssets, type ListAssetsResult } from "./service";

export async function listAssetsHandler(input: { search?: string; locationId?: string; filter?: string }): Promise<ListAssetsResult> {
  const access = await requireAccess(PATRIMONIO_PERMISSIONS.assetsView);
  if (!access.success) return access;
  return listAssets({ search: cleanText(input.search, 80), locationId: cleanText(input.locationId, 60), filter: parseAssetFilter(input.filter) });
}
