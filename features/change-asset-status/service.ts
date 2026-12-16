import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { applyPlan } from "../../shared/apply-plan";
import { ASSET_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { RETIRED } from "../../contracts/types";
import { failure, ok } from "../../shared/results";
import { planStatusChange, type MaintenanceInput } from "../../shared/rules/assets";
import { resolveSupplier, supplierName } from "../../shared/supplier";
import { inTransaction } from "../../shared/stores/unit-of-work";
import { toAssetState } from "../../shared/views";

export type ChangeAssetStatusResult = OperationResult<{ assetId: string; eventId: string }>;

// Mudança de situação fora de uma intervenção. Inclui a baixa ("Baixado"), que exige motivo e não acontece com o
// equipamento emprestado (primeiro a devolução).
export type ChangeAssetStatusInput = { assetId: string; status?: unknown; reason?: unknown; maintenanceDueOn?: unknown; maintenanceSupplierId?: unknown; maintenanceNote?: unknown };

export async function changeAssetStatus(access: SectorAccess, input: ChangeAssetStatusInput): Promise<ChangeAssetStatusResult> {
  return inTransaction(async (unit) => {
    const asset = await unit.lockAsset(input.assetId);
    const outside = outsideSector(access, asset, ASSET_NOT_FOUND);
    if (outside || !asset) return outside ?? failure("NOT_FOUND", ASSET_NOT_FOUND);
    if (input.status === RETIRED && asset.loanedTo) return failure("LENT", `Este equipamento está emprestado para ${asset.loanedTo}. Registre a devolução antes de dar baixa.`);
    // Retorno previsto, assistência e o que se aguarda só valem ao entrar em manutenção (ou aguardando peça).
    let maintenance: MaintenanceInput | undefined;
    if ((input.status === "maintenance" || input.status === "waiting_part") && (input.maintenanceDueOn !== undefined || input.maintenanceSupplierId !== undefined || input.maintenanceNote !== undefined)) {
      const supplier = await resolveSupplier(unit, input.maintenanceSupplierId, asset.maintenanceSupplierId);
      if (!supplier.success) return supplier;
      maintenance = { dueOn: input.maintenanceDueOn, note: input.maintenanceNote, supplier: supplier.data };
    }
    const plan = planStatusChange(toAssetState(asset), input.status, input.reason, maintenance, await supplierName(unit, asset.maintenanceSupplierId));
    if (!plan.success) return plan;
    const eventId = await applyPlan(unit, asset.id, plan.data, access.viewer);
    return ok({ assetId: asset.id, eventId });
  });
}
