import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { applyPlan } from "../../shared/apply-plan";
import { outsideSector } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { planReversal } from "../../shared/rules/assets";
import { inTransaction } from "../../shared/stores/unit-of-work";
import { toAssetState, toEventState } from "../../shared/views";

export type ReverseAssetEventResult = OperationResult<{ assetId: string; eventId: string }>;

const NOT_FOUND = "Registro não encontrado.";

// Estorno: desfaz um registro com OUTRO registro. Os dois ficam no histórico, com data e autor.
export async function reverseAssetEvent(access: SectorAccess, input: { eventId: string; reason: unknown }): Promise<ReverseAssetEventResult> {
  return inTransaction(async (unit) => {
    const found = await unit.findEvent(input.eventId);
    if (!found) return failure("NOT_FOUND", NOT_FOUND);
    const asset = await unit.lockAsset(found.assetId);
    const outside = outsideSector(access, asset, NOT_FOUND);
    if (outside || !asset) return outside ?? failure("NOT_FOUND", NOT_FOUND);
    // Relido com o equipamento travado: outro estorno do mesmo registro pode ter terminado enquanto esperávamos.
    const event = await unit.findEvent(input.eventId);
    if (!event) return failure("NOT_FOUND", NOT_FOUND);

    const plan = planReversal(toAssetState(asset), toEventState(event), input.reason, access.can);
    if (!plan.success) return plan;
    const eventId = await applyPlan(unit, asset.id, plan.data, access.viewer, event.id);
    await unit.markReversed(event.id, eventId);
    return ok({ assetId: asset.id, eventId });
  });
}
