import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { Access } from "../../shared/access";
import { applyPlan } from "../../shared/apply-plan";
import { failure, ok } from "../../shared/results";
import { planStatusChange } from "../../shared/rules/assets";
import { inTransaction } from "../../shared/stores/unit-of-work";
import { toAssetState } from "../../shared/views";

export type ChangeAssetStatusResult = OperationResult<{ assetId: string; eventId: string }>;

// Mudança de situação fora de uma intervenção. Inclui a baixa ("Baixado"), que exige motivo.
export async function changeAssetStatus(access: Access, input: { assetId: string; status: unknown; reason: unknown }): Promise<ChangeAssetStatusResult> {
  return inTransaction(async (unit) => {
    const asset = await unit.lockAsset(input.assetId);
    if (!asset) return failure("NOT_FOUND", "Equipamento não encontrado.");
    const plan = planStatusChange(toAssetState(asset), input.status, input.reason);
    if (!plan.success) return plan;
    const eventId = await applyPlan(unit, asset.id, plan.data, access.viewer);
    return ok({ assetId: asset.id, eventId });
  });
}
