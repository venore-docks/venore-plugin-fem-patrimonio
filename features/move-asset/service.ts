import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { applyPlan } from "../../shared/apply-plan";
import { ASSET_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { planMove } from "../../shared/rules/assets";
import { inTransaction } from "../../shared/stores/unit-of-work";
import { toAssetState } from "../../shared/views";

export type MoveAssetResult = OperationResult<{ assetId: string; eventId: string }>;

export async function moveAsset(access: SectorAccess, input: { assetId: string; locationId: string; reason: unknown }): Promise<MoveAssetResult> {
  return inTransaction(async (unit) => {
    const asset = await unit.lockAsset(input.assetId);
    const outside = outsideSector(access, asset, ASSET_NOT_FOUND);
    if (outside || !asset) return outside ?? failure("NOT_FOUND", ASSET_NOT_FOUND);
    const to = await unit.findLocation(input.locationId);
    const fromLabel = (await unit.findLocationLabel(asset.locationId)) ?? "—";
    const toPlace = to?.active ? { id: to.id, name: (await unit.findLocationLabel(to.id)) ?? to.name } : null;
    const plan = planMove(toAssetState(asset), { name: fromLabel }, toPlace, input.reason);
    if (!plan.success) return plan;
    const eventId = await applyPlan(unit, asset.id, plan.data, access.viewer);
    return ok({ assetId: asset.id, eventId });
  });
}
