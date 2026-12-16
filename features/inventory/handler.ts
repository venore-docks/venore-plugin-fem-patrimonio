import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { InventoryDetail, InventoryScan, InventorySummary } from "../../contracts/types";
import { requireSector } from "../../shared/access";
import { closeInventory, getInventories, getInventory, scanInventory, startInventory, unmarkInventoryItem } from "./service";

// Conferência de local: qualquer pessoa do setor que vê os equipamentos confere. Trazer um equipamento para o local
// é a mudança de local de sempre (liberação "move"), fora daqui.

type Ref = { sector?: unknown; inventoryId?: unknown };
const enter = (input: { sector?: unknown }) => requireSector({ slug: String(input.sector ?? "") }, "viewAssets");

export async function getInventoriesHandler(sector: string): Promise<OperationResult<InventorySummary[]>> {
  const access = await enter({ sector });
  if (!access.success) return access;
  return getInventories(access.data);
}

export async function getInventoryHandler(sector: string, inventoryId: string): Promise<OperationResult<InventoryDetail>> {
  const access = await enter({ sector });
  if (!access.success) return access;
  return getInventory(access.data, inventoryId);
}

export async function startInventoryHandler(input: { sector?: unknown; locationId?: unknown }): Promise<OperationResult<{ inventoryId: string; resumed: boolean }>> {
  const access = await enter(input);
  if (!access.success) return access;
  return startInventory(access.data, input);
}

export async function scanInventoryHandler(input: Ref & { code?: unknown; assetId?: unknown }): Promise<OperationResult<InventoryScan>> {
  const access = await enter(input);
  if (!access.success) return access;
  return scanInventory(access.data, { inventoryId: String(input.inventoryId ?? ""), code: input.code, assetId: input.assetId });
}

export async function unmarkInventoryItemHandler(input: Ref & { assetId?: unknown }): Promise<OperationResult<{ inventoryId: string }>> {
  const access = await enter(input);
  if (!access.success) return access;
  return unmarkInventoryItem(access.data, { inventoryId: String(input.inventoryId ?? ""), assetId: String(input.assetId ?? "") });
}

export async function closeInventoryHandler(input: Ref): Promise<OperationResult<{ inventoryId: string }>> {
  const access = await enter(input);
  if (!access.success) return access;
  return closeInventory(access.data, { inventoryId: String(input.inventoryId ?? "") });
}
