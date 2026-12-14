import "server-only";
import { requireAccess } from "../../shared/access";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { parseCents } from "../../shared/rules/money";
import type { RegisterAssetForm } from "../register-asset/handler";
import { editAsset, type EditAssetResult } from "./service";

export type EditAssetForm = Omit<RegisterAssetForm, "locationId" | "status"> & { assetId?: unknown };

export async function editAssetHandler(input: EditAssetForm): Promise<EditAssetResult> {
  const access = await requireAccess(PATRIMONIO_PERMISSIONS.assetsRegister);
  if (!access.success) return access;
  const { assetId, purchasePrice, labelCode, ...fields } = input;
  return editAsset(access.data, { assetId: String(assetId ?? ""), fields: { ...fields, purchasePriceCents: parseCents(purchasePrice) }, labelCode });
}
