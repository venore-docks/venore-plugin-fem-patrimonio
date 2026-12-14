import "server-only";
import { requireAccess } from "../../shared/access";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { changeAssetStatus, type ChangeAssetStatusResult } from "./service";

export async function changeAssetStatusHandler(input: { assetId?: unknown; status?: unknown; reason?: unknown }): Promise<ChangeAssetStatusResult> {
  const access = await requireAccess(PATRIMONIO_PERMISSIONS.assetsMove);
  if (!access.success) return access;
  return changeAssetStatus(access.data, { assetId: String(input.assetId ?? ""), status: input.status, reason: input.reason });
}
