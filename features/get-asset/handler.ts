import "server-only";
import { cache } from "react";
import { requireAssetSector } from "../../shared/asset-access";
import { getAsset, type GetAssetResult } from "./service";

// `cache`: a ficha e a trilha (breadcrumbs.ts) pedem o mesmo equipamento no mesmo request; assim o banco é lido uma vez.
export const getAssetHandler = cache(async (assetId: string): Promise<GetAssetResult> => {
  const access = await requireAssetSector(assetId, "viewAssets");
  if (!access.success) return access;
  return getAsset(access.data, assetId);
});
