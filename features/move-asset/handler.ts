import "server-only";
import { requireAccess } from "../../shared/access";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { moveAsset, type MoveAssetResult } from "./service";

export async function moveAssetHandler(input: { assetId?: unknown; locationId?: unknown; reason?: unknown }): Promise<MoveAssetResult> {
  const access = await requireAccess(PATRIMONIO_PERMISSIONS.assetsMove);
  if (!access.success) return access;
  return moveAsset(access.data, { assetId: String(input.assetId ?? ""), locationId: String(input.locationId ?? ""), reason: input.reason });
}
