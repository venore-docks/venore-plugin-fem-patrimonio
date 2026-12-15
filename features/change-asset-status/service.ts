import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { applyPlan } from "../../shared/apply-plan";
import { ASSET_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { RETIRED } from "../../contracts/types";
import { failure, ok } from "../../shared/results";
import { planStatusChange } from "../../shared/rules/assets";
import { inTransaction } from "../../shared/stores/unit-of-work";
import { toAssetState } from "../../shared/views";

export type ChangeAssetStatusResult = OperationResult<{ assetId: string; eventId: string }>;

// Mudança de situação fora de uma intervenção. Inclui a baixa ("Baixado"), que exige motivo e não acontece com o
// equipamento emprestado (primeiro a devolução).
export async function changeAssetStatus(access: SectorAccess, input: { assetId: string; status: unknown; reason: unknown }): Promise<ChangeAssetStatusResult> {
  return inTransaction(async (unit) => {
    const asset = await unit.lockAsset(input.assetId);
    const outside = outsideSector(access, asset, ASSET_NOT_FOUND);
    if (outside || !asset) return outside ?? failure("NOT_FOUND", ASSET_NOT_FOUND);
    if (input.status === RETIRED && asset.loanedTo) return failure("LENT", `Este equipamento está emprestado para ${asset.loanedTo}. Registre a devolução antes de dar baixa.`);
    const plan = planStatusChange(toAssetState(asset), input.status, input.reason);
    if (!plan.success) return plan;
    const eventId = await applyPlan(unit, asset.id, plan.data, access.viewer);
    return ok({ assetId: asset.id, eventId });
  });
}
