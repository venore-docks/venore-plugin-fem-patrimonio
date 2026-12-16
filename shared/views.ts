import type { AssetEventState, AssetState, AssetSummary, StockItemSummary } from "../contracts/types";
import { normalizeCustomValues } from "./rules/custom-fields";
import { assetDisplayName, assetWarnings } from "./rules/assets";
import { stockWarning } from "./rules/stock";

// Conversões entre a linha do banco e o que as regras e a tela usam. Puro (recebe a linha por tipo estrutural).

type AssetLike = AssetState & { categoryName: string; locationName: string };

export function toAssetState(row: AssetState): AssetState {
  return {
    id: row.id,
    assetNumber: row.assetNumber,
    labelCode: row.labelCode,
    legacyTag: row.legacyTag,
    categoryId: row.categoryId,
    brand: row.brand,
    model: row.model,
    serial: row.serial,
    locationId: row.locationId,
    custodianName: row.custodianName,
    responsibleEmail: row.responsibleEmail ?? null,
    responsibleName: row.responsibleName ?? "",
    teamId: row.teamId ?? null,
    customValues: normalizeCustomValues(row.customValues),
    acquiredOn: row.acquiredOn,
    purchasePriceCents: row.purchasePriceCents,
    purchaseSupplierId: row.purchaseSupplierId ?? null,
    invoiceNumber: row.invoiceNumber ?? "",
    maintenanceDueOn: row.maintenanceDueOn ?? null,
    maintenanceSupplierId: row.maintenanceSupplierId ?? null,
    maintenanceNote: row.maintenanceNote ?? "",
    warrantyUntil: row.warrantyUntil,
    status: row.status,
    lampHours: row.lampHours,
    lampLifeHours: row.lampLifeHours,
    loanedTo: row.loanedTo,
    loanDueOn: row.loanDueOn,
    notes: row.notes,
  };
}

export function toSummary(record: AssetLike, today: string): AssetSummary {
  return {
    id: record.id,
    assetNumber: record.assetNumber,
    labelCode: record.labelCode ?? null,
    name: assetDisplayName(record),
    locationName: record.locationName,
    status: record.status,
    warnings: assetWarnings(record, today),
  };
}

/** O registro do histórico como as regras o leem (a linha do banco guarda a data como Date). */
export function toEventState(row: Omit<AssetEventState, "occurredAt"> & { occurredAt: Date }): AssetEventState {
  return { id: row.id, assetId: row.assetId, type: row.type, data: row.data, laborCents: row.laborCents, occurredAt: row.occurredAt.toISOString(), reversedByEventId: row.reversedByEventId };
}

type StockLike = { id: string; code: string; name: string; unit: string; quantity: number; minQuantity: number; active: boolean; locationName: string | null };

export function toStockSummary(record: StockLike): StockItemSummary {
  return {
    id: record.id,
    code: record.code,
    name: record.name,
    unit: record.unit,
    quantity: record.quantity,
    minQuantity: record.minQuantity,
    locationName: record.locationName,
    active: record.active,
    warning: stockWarning(record),
  };
}
