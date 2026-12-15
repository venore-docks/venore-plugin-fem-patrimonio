import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { applyPlan } from "../../shared/apply-plan";
import { ASSET_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { todayIso } from "../../shared/dates";
import { failure, ok } from "../../shared/results";
import { planLoan, planReturn, type LoanInput } from "../../shared/rules/assets";
import { inTransaction } from "../../shared/stores/unit-of-work";
import { toAssetState } from "../../shared/views";

export type LoanResult = OperationResult<{ assetId: string; eventId: string }>;

// Empréstimo: o equipamento continua no local de cadastro e ganha "com quem está" e, se combinado, o dia da devolução.
// Atraso vira aviso na ficha, na lista e no início do setor. A devolução fecha o empréstimo; as duas pontas ficam no
// histórico e se desfazem com estorno.
export async function lendAsset(access: SectorAccess, input: LoanInput & { assetId: string }, now: Date = new Date()): Promise<LoanResult> {
  return inTransaction(async (unit) => {
    const asset = await unit.lockAsset(input.assetId);
    const outside = outsideSector(access, asset, ASSET_NOT_FOUND);
    if (outside || !asset) return outside ?? failure("NOT_FOUND", ASSET_NOT_FOUND);
    const plan = planLoan(toAssetState(asset), input, todayIso(now));
    if (!plan.success) return plan;
    const eventId = await applyPlan(unit, asset.id, plan.data, access.viewer);
    return ok({ assetId: asset.id, eventId });
  });
}

export async function returnAsset(access: SectorAccess, input: { assetId: string; note: unknown }): Promise<LoanResult> {
  return inTransaction(async (unit) => {
    const asset = await unit.lockAsset(input.assetId);
    const outside = outsideSector(access, asset, ASSET_NOT_FOUND);
    if (outside || !asset) return outside ?? failure("NOT_FOUND", ASSET_NOT_FOUND);
    const plan = planReturn(toAssetState(asset), input.note);
    if (!plan.success) return plan;
    const eventId = await applyPlan(unit, asset.id, plan.data, access.viewer);
    return ok({ assetId: asset.id, eventId });
  });
}
