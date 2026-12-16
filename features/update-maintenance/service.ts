import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import { applyPlan } from "../../shared/apply-plan";
import { failure, ok } from "../../shared/results";
import { planMaintenanceUpdate } from "../../shared/rules/assets";
import type { SectorAccess } from "../../shared/sector-access";
import { ASSET_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { inTransaction } from "../../shared/stores/unit-of-work";
import { resolveSupplier, supplierName } from "../../shared/supplier";
import { toAssetState } from "../../shared/views";

export type UpdateMaintenanceInput = { assetId: string; dueOn?: unknown; supplierId?: unknown; note?: unknown };

// Corrige os dados da manutenção em aberto (retorno previsto, assistência, o que se aguarda) sem mudar a situação.
// Fica no histórico como correção.
export async function updateMaintenance(access: SectorAccess, input: UpdateMaintenanceInput): Promise<OperationResult<{ assetId: string; eventId: string }>> {
  return inTransaction(async (unit) => {
    const asset = await unit.lockAsset(input.assetId);
    const outside = outsideSector(access, asset, ASSET_NOT_FOUND);
    if (outside || !asset) return outside ?? failure("NOT_FOUND", ASSET_NOT_FOUND);
    const supplier = await resolveSupplier(unit, input.supplierId, asset.maintenanceSupplierId);
    if (!supplier.success) return supplier;
    const plan = planMaintenanceUpdate(toAssetState(asset), { dueOn: input.dueOn, note: input.note, supplier: supplier.data }, await supplierName(unit, asset.maintenanceSupplierId));
    if (!plan.success) return plan;
    const eventId = await applyPlan(unit, asset.id, plan.data, access.viewer);
    return ok({ assetId: asset.id, eventId });
  });
}
