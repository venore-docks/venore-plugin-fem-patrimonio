import "server-only";
import { requireAccess } from "../../shared/access";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { parseCents } from "../../shared/rules/money";
import { registerAsset, type RegisterAssetResult } from "./service";

export type RegisterAssetForm = {
  assetNumber?: unknown;
  categoryId?: unknown;
  brand?: unknown;
  model?: unknown;
  serial?: unknown;
  custodianName?: unknown;
  acquiredOn?: unknown;
  /** Como a pessoa digitou ("1.234,56"). */
  purchasePrice?: unknown;
  warrantyUntil?: unknown;
  lampHours?: unknown;
  lampLifeHours?: unknown;
  notes?: unknown;
  locationId?: unknown;
  status?: unknown;
  labelCode?: unknown;
};

export async function registerAssetHandler(input: RegisterAssetForm): Promise<RegisterAssetResult> {
  const access = await requireAccess(PATRIMONIO_PERMISSIONS.assetsRegister);
  if (!access.success) return access;
  const { purchasePrice, ...rest } = input;
  return registerAsset(access.data, { ...rest, purchasePriceCents: parseCents(purchasePrice) });
}
