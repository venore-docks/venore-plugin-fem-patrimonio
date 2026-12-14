import "server-only";
import { cache } from "react";
import { requireAccess } from "../../shared/access";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { getAsset, type GetAssetResult } from "./service";

// `cache`: a ficha e a trilha (breadcrumbs.ts) pedem o mesmo equipamento no mesmo request; assim o banco é lido uma vez.
export const getAssetHandler = cache(async (assetId: string): Promise<GetAssetResult> => {
  const access = await requireAccess(PATRIMONIO_PERMISSIONS.assetsView);
  if (!access.success) return access;
  return getAsset(access.data, assetId);
});
