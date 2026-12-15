import "server-only";
import { requireAssetSector } from "../../shared/asset-access";
import { changeAssetStatus, type ChangeAssetStatusResult } from "./service";

export async function changeAssetStatusHandler(input: { assetId?: unknown; status?: unknown; reason?: unknown }): Promise<ChangeAssetStatusResult> {
  const assetId = String(input.assetId ?? "");
  const access = await requireAssetSector(assetId, "move");
  if (!access.success) return access;
  return changeAssetStatus(access.data, { assetId, status: input.status, reason: input.reason });
}
