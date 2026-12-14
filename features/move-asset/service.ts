import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { Access } from "../../shared/access";
import { applyPlan } from "../../shared/apply-plan";
import { failure, ok } from "../../shared/results";
import { planMove } from "../../shared/rules/assets";
import { inTransaction } from "../../shared/stores/unit-of-work";
import { toAssetState } from "../../shared/views";

export type MoveAssetResult = OperationResult<{ assetId: string; eventId: string }>;

export async function moveAsset(access: Access, input: { assetId: string; locationId: string; reason: unknown }): Promise<MoveAssetResult> {
  return inTransaction(async (unit) => {
    const asset = await unit.lockAsset(input.assetId);
    if (!asset) return failure("NOT_FOUND", "Equipamento não encontrado.");
    const from = await unit.findLocation(asset.locationId);
    const to = await unit.findLocation(input.locationId);
    const plan = planMove(toAssetState(asset), { name: from?.name ?? "—" }, to?.active ? to : null, input.reason);
    if (!plan.success) return plan;
    const eventId = await applyPlan(unit, asset.id, plan.data, access.viewer);
    return ok({ assetId: asset.id, eventId });
  });
}
