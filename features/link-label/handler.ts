import "server-only";
import { requireAssetSector } from "../../shared/asset-access";
import { linkLabel, type LinkLabelResult } from "./service";

export async function linkLabelHandler(input: { assetId?: unknown; labelCode?: unknown }): Promise<LinkLabelResult> {
  const assetId = String(input.assetId ?? "");
  const access = await requireAssetSector(assetId, "registerAssets");
  if (!access.success) return access;
  return linkLabel(access.data, { assetId, labelCode: input.labelCode });
}
