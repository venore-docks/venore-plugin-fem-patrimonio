import type { OperationResult } from "@venore/plugin-sdk";
import { RETIRED, type AssetStatus } from "../../contracts/types";
import { failure, ok } from "../results";

// Conferência (inventário) de um local. Puro. A conferência registra o que foi achado; não muda equipamento nenhum
// (mudar de local é ação à parte, com registro próprio). Depois de encerrada, não muda mais.

export type InventoryState = { id: string; sectorId: string; locationId: string; closedAt: Date | null };
export type InventoryItemState = { assetId: string; expected: boolean; foundAt: Date | null };

export const INVENTORY_CLOSED = "Esta conferência já foi encerrada.";
export const INVENTORY_NOT_FOUND = "Conferência não encontrada.";

/** Equipamentos que a conferência espera achar: os do setor cadastrados no local, fora os baixados. */
export function expectedAt<T extends { status: AssetStatus }>(assets: readonly T[]): T[] {
  return assets.filter((asset) => asset.status !== RETIRED);
}

export type ScanPlan =
  | { outcome: "found" }
  | { outcome: "already" }
  /** Não estava na lista: entra como achado. `expected`: o cadastro já aponta para este local (chegou depois do início). */
  | { outcome: "new"; expected: boolean };

export function planScan(inventory: InventoryState, asset: { id: string; sectorId: string; locationId: string; status: AssetStatus } | null, item: InventoryItemState | null): OperationResult<ScanPlan> {
  if (inventory.closedAt) return failure("CLOSED", INVENTORY_CLOSED);
  if (!asset || asset.sectorId !== inventory.sectorId) return failure("NOT_FOUND", "Este código não é de um equipamento deste setor.");
  if (asset.status === RETIRED) return failure("RETIRED", "Este equipamento foi baixado. Se ele está aqui, mude a situação na ficha dele.");
  if (item) return ok(item.foundAt ? { outcome: "already" } : { outcome: "found" });
  return ok({ outcome: "new", expected: asset.locationId === inventory.locationId });
}

export function inventoryTotals(items: readonly InventoryItemState[]): { expected: number; found: number; missing: number; outOfPlace: number } {
  const expected = items.filter((item) => item.expected);
  const found = expected.filter((item) => item.foundAt).length;
  return { expected: expected.length, found, missing: expected.length - found, outOfPlace: items.filter((item) => !item.expected && item.foundAt).length };
}
