import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { Access } from "../../shared/access";
import { applyPlan } from "../../shared/apply-plan";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { failure, ok } from "../../shared/results";
import { planIntervention, type InterventionInput } from "../../shared/rules/assets";
import { inTransaction } from "../../shared/stores/unit-of-work";
import { toAssetState } from "../../shared/views";

export type RegisterInterventionResult = OperationResult<{ assetId: string; eventId: string }>;

// O que foi feito no equipamento: tipo, descrição, como ele ficou e, no projetor, as horas de lâmpada. Mão de obra
// (serviço de terceiro) só entra de quem vê valores.
export async function registerIntervention(access: Access, assetId: string, input: InterventionInput): Promise<RegisterInterventionResult> {
  return inTransaction(async (unit) => {
    const asset = await unit.lockAsset(assetId);
    if (!asset) return failure("NOT_FOUND", "Equipamento não encontrado.");
    const category = await unit.findCategory(asset.categoryId);
    const plan = planIntervention(toAssetState(asset), input, { tracksLampHours: category?.tracksLampHours ?? false, canSeeCosts: access.can(PATRIMONIO_PERMISSIONS.costsView) });
    if (!plan.success) return plan;
    const eventId = await applyPlan(unit, asset.id, plan.data, access.viewer);
    return ok({ assetId: asset.id, eventId });
  });
}
