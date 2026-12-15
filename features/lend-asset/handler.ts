import "server-only";
import { requireAssetSector } from "../../shared/asset-access";
import { lendAsset, returnAsset, type LoanResult } from "./service";

export async function lendAssetHandler(input: { assetId?: unknown; borrower?: unknown; dueOn?: unknown; note?: unknown }): Promise<LoanResult> {
  const assetId = String(input.assetId ?? "");
  const access = await requireAssetSector(assetId, "lend");
  if (!access.success) return access;
  return lendAsset(access.data, { assetId, borrower: input.borrower, dueOn: input.dueOn, note: input.note });
}

export async function returnAssetHandler(input: { assetId?: unknown; note?: unknown }): Promise<LoanResult> {
  const assetId = String(input.assetId ?? "");
  const access = await requireAssetSector(assetId, "lend");
  if (!access.success) return access;
  return returnAsset(access.data, { assetId, note: input.note });
}
