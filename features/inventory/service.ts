import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { InventoryDetail, InventoryItemView, InventoryScan, InventorySummary } from "../../contracts/types";
import { findAssetIdByCode } from "../../shared/find-asset-by-code";
import { failure, ok } from "../../shared/results";
import { assetDisplayName } from "../../shared/rules/assets";
import { INVENTORY_CLOSED, INVENTORY_NOT_FOUND, expectedAt, inventoryTotals, planScan } from "../../shared/rules/inventory";
import type { SectorAccess } from "../../shared/sector-access";
import { outsideSector } from "../../shared/sector-access";
import { listAssetRecords } from "../../shared/stores/asset-store";
import { findInventory, listInventories, listInventoryItems, type InventoryItemRow, type InventoryRow } from "../../shared/stores/inventory-store";
import { inTransaction } from "../../shared/stores/unit-of-work";

// Conferência (inventário) de um local: a lista do que o cadastro diz que está lá, e a pessoa vai lendo as etiquetas.
// O que não for lido fica como "não encontrado"; o que for lido e é de outro local fica como "fora do lugar". A
// conferência não muda equipamento nenhum: trazer para este local é a mudança de local de sempre, com registro
// próprio no histórico. Encerrada, vira relatório e não muda mais.

/** Quantas conferências a lista do setor mostra. */
const LIST_LIMIT = 30;

function summary(row: InventoryRow, items: InventoryItemRow[]): InventorySummary {
  return { id: row.id, locationName: row.locationName, startedByName: row.startedByName, startedAt: row.startedAt.toISOString(), closedAt: row.closedAt?.toISOString() ?? null, ...inventoryTotals(items) };
}

export async function getInventories(access: SectorAccess): Promise<OperationResult<InventorySummary[]>> {
  const rows = await listInventories(access.sector.id, LIST_LIMIT);
  const items = await listInventoryItems(rows.map((row) => row.id));
  return ok(rows.map((row) => summary(row, items.filter((item) => item.inventoryId === row.id))));
}

export async function getInventory(access: SectorAccess, inventoryId: string): Promise<OperationResult<InventoryDetail>> {
  const row = await findInventory(inventoryId);
  const outside = outsideSector(access, row, INVENTORY_NOT_FOUND);
  if (outside || !row) return outside ?? failure("NOT_FOUND", INVENTORY_NOT_FOUND);
  const [items, records] = await Promise.all([listInventoryItems([row.id]), listAssetRecords(access.sector.id)]);
  const byId = new Map(records.map((record) => [record.id, record]));
  const open = row.closedAt === null;
  const views = items.flatMap((item): (InventoryItemView & { expected: boolean })[] => {
    const record = byId.get(item.assetId);
    if (!record) return [];
    return [
      {
        expected: item.expected,
        assetId: record.id,
        assetNumber: record.assetNumber,
        name: assetDisplayName(record),
        foundAt: item.foundAt?.toISOString() ?? null,
        foundByName: item.foundByName,
        fromLocationName: item.fromLocationName,
        currentLocationName: record.locationName,
        // Achado fora do lugar e o cadastro ainda aponta para outro local: dá para trazer para cá.
        canMoveHere: open && !item.expected && item.foundAt !== null && record.locationId !== row.locationId && access.can("move"),
      },
    ];
  });
  views.sort((a, b) => a.assetNumber.localeCompare(b.assetNumber));
  const strip = ({ expected: _expected, ...view }: InventoryItemView & { expected: boolean }): InventoryItemView => view;
  return ok({
    ...summary(row, items),
    locationId: row.locationId,
    missingItems: views.filter((view) => view.expected && !view.foundAt).map(strip),
    foundItems: views.filter((view) => view.expected && view.foundAt).map(strip),
    outOfPlaceItems: views.filter((view) => !view.expected && view.foundAt).map(strip),
  });
}

/** Começa a conferência de um local. Se o setor já tem uma aberta nesse local, devolve ela (não abre duas). */
export async function startInventory(access: SectorAccess, input: { locationId?: unknown }, now: Date = new Date()): Promise<OperationResult<{ inventoryId: string; resumed: boolean }>> {
  return inTransaction<{ inventoryId: string; resumed: boolean }>(async (unit) => {
    const location = await unit.findLocation(String(input.locationId ?? ""));
    if (!location || !location.active) return failure("VALIDATION", "Escolha o local da conferência.");
    const open = await unit.openInventoryAt(access.sector.id, location.id);
    if (open) return ok({ inventoryId: open.id, resumed: true });
    const expected = expectedAt(await unit.listAssetsAt(access.sector.id, location.id));
    const inventory = await unit.insertInventory({ sectorId: access.sector.id, locationId: location.id, locationName: (await unit.findLocationLabel(location.id)) ?? location.name, actor: access.viewer, startedAt: now });
    await unit.insertInventoryItems(expected.map((asset) => ({ inventoryId: inventory.id, assetId: asset.id, expected: true })));
    return ok({ inventoryId: inventory.id, resumed: false });
  });
}

/** `code`: o que a pessoa leu (QR) ou digitou. `assetId`: marcar direto da lista (sem etiqueta para ler). */
export async function scanInventory(access: SectorAccess, input: { inventoryId: string; code?: unknown; assetId?: unknown }, now: Date = new Date()): Promise<OperationResult<InventoryScan>> {
  const wantedId = typeof input.assetId === "string" && input.assetId ? input.assetId : (await findAssetIdByCode(input.code)).assetId;
  return inTransaction<InventoryScan>(async (unit) => {
    const inventory = await unit.lockInventory(input.inventoryId);
    const outside = outsideSector(access, inventory, INVENTORY_NOT_FOUND);
    if (outside || !inventory) return outside ?? failure("NOT_FOUND", INVENTORY_NOT_FOUND);
    const asset = wantedId ? await unit.lockAsset(wantedId) : null;
    const item = asset ? await unit.findInventoryItem(inventory.id, asset.id) : null;
    const plan = planScan(inventory, asset, item);
    if (!plan.success || !asset) return plan.success ? failure("NOT_FOUND", INVENTORY_NOT_FOUND) : plan;
    const category = await unit.findCategory(asset.categoryId);
    const base = { assetId: asset.id, assetNumber: asset.assetNumber, name: assetDisplayName({ categoryName: category?.name ?? "", brand: asset.brand, model: asset.model }) };
    const found = { foundAt: now, foundByName: access.viewer.name };
    if (plan.data.outcome === "already") return ok({ ...base, outcome: "already", fromLocationName: item?.fromLocationName ?? null });
    if (plan.data.outcome === "found") {
      await unit.markInventoryItem(inventory.id, asset.id, found);
      // Linha que já existia: esperado, ou fora do lugar que tinha sido desmarcado.
      return ok({ ...base, outcome: item?.expected ? "found" : "out_of_place", fromLocationName: item?.fromLocationName ?? null });
    }
    const fromLocationName = plan.data.expected ? null : ((await unit.findLocationLabel(asset.locationId)) ?? "outro local");
    await unit.insertInventoryItems([{ inventoryId: inventory.id, assetId: asset.id, expected: plan.data.expected, fromLocationName, ...found }]);
    return ok({ ...base, outcome: plan.data.expected ? "found" : "out_of_place", fromLocationName });
  });
}

/** Desmarca um equipamento marcado por engano, enquanto a conferência está aberta. */
export async function unmarkInventoryItem(access: SectorAccess, input: { inventoryId: string; assetId: string }): Promise<OperationResult<{ inventoryId: string }>> {
  return inTransaction(async (unit) => {
    const inventory = await unit.lockInventory(input.inventoryId);
    const outside = outsideSector(access, inventory, INVENTORY_NOT_FOUND);
    if (outside || !inventory) return outside ?? failure("NOT_FOUND", INVENTORY_NOT_FOUND);
    if (inventory.closedAt) return failure("CLOSED", INVENTORY_CLOSED);
    const item = await unit.findInventoryItem(inventory.id, input.assetId);
    if (!item?.foundAt) return failure("NOTHING_CHANGED", "Este equipamento não está marcado nesta conferência.");
    await unit.markInventoryItem(inventory.id, input.assetId, { foundAt: null, foundByName: null });
    return ok({ inventoryId: inventory.id });
  });
}

export async function closeInventory(access: SectorAccess, input: { inventoryId: string }, now: Date = new Date()): Promise<OperationResult<{ inventoryId: string }>> {
  return inTransaction(async (unit) => {
    const inventory = await unit.lockInventory(input.inventoryId);
    const outside = outsideSector(access, inventory, INVENTORY_NOT_FOUND);
    if (outside || !inventory) return outside ?? failure("NOT_FOUND", INVENTORY_NOT_FOUND);
    if (inventory.closedAt) return failure("CLOSED", INVENTORY_CLOSED);
    await unit.closeInventory(inventory.id, { closedAt: now, closedByName: access.viewer.name });
    return ok({ inventoryId: inventory.id });
  });
}
