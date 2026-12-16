import "server-only";
import { requireAssetSector } from "../../shared/asset-access";
import { deleteAsset, type DeleteAssetResult } from "./service";

export async function deleteAssetHandler(input: { assetId?: unknown; confirmation?: unknown }): Promise<DeleteAssetResult> {
  const assetId = String(input.assetId ?? "");
  const access = await requireAssetSector(assetId, "manageSector");
  if (!access.success) return access;
  return deleteAsset(access.data, { assetId, confirmation: input.confirmation });
}
