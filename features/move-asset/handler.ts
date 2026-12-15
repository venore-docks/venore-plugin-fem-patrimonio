import "server-only";
import { requireAssetSector } from "../../shared/asset-access";
import { moveAsset, type MoveAssetResult } from "./service";

export async function moveAssetHandler(input: { assetId?: unknown; locationId?: unknown; reason?: unknown }): Promise<MoveAssetResult> {
  const assetId = String(input.assetId ?? "");
  const access = await requireAssetSector(assetId, "move");
  if (!access.success) return access;
  return moveAsset(access.data, { assetId, locationId: String(input.locationId ?? ""), reason: input.reason });
}
