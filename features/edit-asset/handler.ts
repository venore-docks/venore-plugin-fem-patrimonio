import "server-only";
import { requireAssetSector } from "../../shared/asset-access";
import { findPortalPerson } from "../../shared/people";
import { parseCents } from "../../shared/rules/money";
import type { RegisterAssetForm } from "../register-asset/handler";
import { editAsset, type EditAssetResult } from "./service";

export type EditAssetForm = Omit<RegisterAssetForm, "sector" | "locationId" | "status"> & { assetId?: unknown };

export async function editAssetHandler(input: EditAssetForm): Promise<EditAssetResult> {
  const { assetId, purchasePrice, labelCode, ...fields } = input;
  const access = await requireAssetSector(String(assetId ?? ""), "registerAssets");
  if (!access.success) return access;
  return editAsset(access.data, { assetId: String(assetId ?? ""), fields: { ...fields, purchasePriceCents: parseCents(purchasePrice) }, labelCode }, findPortalPerson);
}
