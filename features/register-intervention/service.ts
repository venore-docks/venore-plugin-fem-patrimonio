import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { applyPlan } from "../../shared/apply-plan";
import { ASSET_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { planIntervention, type InterventionInput } from "../../shared/rules/assets";
import { inTransaction } from "../../shared/stores/unit-of-work";
import { supplierName } from "../../shared/supplier";
import { toAssetState } from "../../shared/views";

export type RegisterInterventionResult = OperationResult<{ assetId: string; eventId: string }>;

// O que foi feito no equipamento: tipo, descrição, como ele ficou e, em categoria que controla lâmpada, as horas dela.
// Mão de obra (serviço de terceiro) só entra de quem vê valores.
export async function registerIntervention(access: SectorAccess, assetId: string, input: InterventionInput): Promise<RegisterInterventionResult> {
  return inTransaction(async (unit) => {
    const asset = await unit.lockAsset(assetId);
    const outside = outsideSector(access, asset, ASSET_NOT_FOUND);
    if (outside || !asset) return outside ?? failure("NOT_FOUND", ASSET_NOT_FOUND);
    const category = await unit.findCategory(asset.categoryId);
    const tracksLampHours = Boolean(category?.tracksLampHours) && access.hasFeature("lamp_hours");
    const plan = planIntervention(toAssetState(asset), input, { tracksLampHours, canSeeCosts: access.can("viewCosts"), maintenanceSupplierName: await supplierName(unit, asset.maintenanceSupplierId) });
    if (!plan.success) return plan;
    const eventId = await applyPlan(unit, asset.id, plan.data, access.viewer);
    return ok({ assetId: asset.id, eventId });
  });
}
