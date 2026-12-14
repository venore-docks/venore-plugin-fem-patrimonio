import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { Access } from "../../shared/access";
import { applyPlan } from "../../shared/apply-plan";
import { failure, ok } from "../../shared/results";
import { planReversal } from "../../shared/rules/assets";
import { inTransaction } from "../../shared/stores/unit-of-work";
import { toAssetState, toEventState } from "../../shared/views";

export type ReverseAssetEventResult = OperationResult<{ assetId: string; eventId: string }>;

// Estorno: desfaz um registro com OUTRO registro. Os dois ficam no histórico, com data e autor.
export async function reverseAssetEvent(access: Access, input: { eventId: string; reason: unknown }): Promise<ReverseAssetEventResult> {
  return inTransaction(async (unit) => {
    const found = await unit.findEvent(input.eventId);
    if (!found) return failure("NOT_FOUND", "Registro não encontrado.");
    const asset = await unit.lockAsset(found.assetId);
    if (!asset) return failure("NOT_FOUND", "Equipamento não encontrado.");
    // Relido com o equipamento travado: outro estorno do mesmo registro pode ter terminado enquanto esperávamos.
    const event = await unit.findEvent(input.eventId);
    if (!event) return failure("NOT_FOUND", "Registro não encontrado.");

    const plan = planReversal(toAssetState(asset), toEventState(event), input.reason, access.can);
    if (!plan.success) return plan;
    const eventId = await applyPlan(unit, asset.id, plan.data, access.viewer, event.id);
    await unit.markReversed(event.id, eventId);
    return ok({ assetId: asset.id, eventId });
  });
}
