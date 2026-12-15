import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import { requireSector } from "./access";
import type { Capability } from "./features";
import { ASSET_NOT_FOUND, STOCK_ITEM_NOT_FOUND, type SectorAccess } from "./sector-access";
import { findAssetSectorId } from "./stores/asset-store";
import { findStockItemSectorId } from "./stores/stock-store";

// Quando a tela manda só o id de um registro, o setor sai do próprio registro. Quem não atua nesse setor recebe "não
// encontrado": nem a existência do registro é revelada.

export async function requireAssetSector(assetId: string, capability?: Capability | Capability[]): Promise<OperationResult<SectorAccess>> {
  return requireSector({ id: await findAssetSectorId(assetId) }, capability, ASSET_NOT_FOUND);
}

export async function requireStockItemSector(itemId: string, capability?: Capability | Capability[]): Promise<OperationResult<SectorAccess>> {
  return requireSector({ id: await findStockItemSectorId(itemId) }, capability, STOCK_ITEM_NOT_FOUND);
}
