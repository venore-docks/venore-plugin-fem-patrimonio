import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { AssetLinkView } from "../../contracts/types";
import { requireAssetSector } from "../../shared/asset-access";
import { requireSector } from "../../shared/access";
import { addAssetLink, getAssetLinks, removeAssetLink } from "./service";

export async function getAssetLinksHandler(assetId: string): Promise<AssetLinkView[]> {
  const access = await requireAssetSector(assetId, "viewAssets");
  if (!access.success) return [];
  return getAssetLinks(access.data, assetId);
}

export async function addAssetLinkHandler(input: { assetId?: unknown; otherCode?: unknown; kind?: unknown; note?: unknown }): Promise<OperationResult<{ linkId: string }>> {
  const assetId = String(input.assetId ?? "");
  const access = await requireAssetSector(assetId, "registerAssets");
  if (!access.success) return access;
  return addAssetLink(access.data, { ...input, assetId });
}

/** A tela manda o setor (o vínculo é conferido de novo no service, pelo equipamento dele). */
export async function removeAssetLinkHandler(input: { sector?: unknown; linkId?: unknown }): Promise<OperationResult<{ linkId: string }>> {
  const access = await requireSector({ slug: String(input.sector ?? "") }, "registerAssets");
  if (!access.success) return access;
  return removeAssetLink(access.data, { linkId: String(input.linkId ?? "") });
}
