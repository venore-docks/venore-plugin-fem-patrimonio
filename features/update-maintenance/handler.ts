import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import { requireAssetSector } from "../../shared/asset-access";
import { updateMaintenance } from "./service";

export async function updateMaintenanceHandler(input: { assetId?: unknown; dueOn?: unknown; supplierId?: unknown; note?: unknown }): Promise<OperationResult<{ assetId: string; eventId: string }>> {
  const assetId = String(input.assetId ?? "");
  const access = await requireAssetSector(assetId, "move");
  if (!access.success) return access;
  return updateMaintenance(access.data, { ...input, assetId });
}
