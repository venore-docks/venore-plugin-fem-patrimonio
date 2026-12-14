import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { AssetDetail } from "../../contracts/types";
import type { Access } from "../../shared/access";
import { todayIso } from "../../shared/dates";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { failure, ok } from "../../shared/results";
import { assetDisplayName, assetWarnings, reversalPermission } from "../../shared/rules/assets";
import { assetCosts, describeEvent } from "../../shared/rules/events";
import { findAssetRecord, listAssetEvents } from "../../shared/stores/asset-store";

export type GetAssetResult = OperationResult<AssetDetail>;

// A ficha: dados, avisos e o histórico já descrito para quem está vendo. Valores (compra, mão de obra) só saem
// daqui para quem tem a permissão de vê-los.
export async function getAsset(access: Access, assetId: string, now: Date = new Date()): Promise<GetAssetResult> {
  const record = await findAssetRecord(assetId);
  if (!record) return failure("NOT_FOUND", "Equipamento não encontrado.");
  const events = await listAssetEvents(assetId);
  const canSeeCosts = access.can(PATRIMONIO_PERMISSIONS.costsView);

  return ok({
    id: record.id,
    assetNumber: record.assetNumber,
    name: assetDisplayName(record),
    categoryId: record.categoryId,
    categoryName: record.categoryName,
    tracksLampHours: record.tracksLampHours,
    brand: record.brand,
    model: record.model,
    serial: record.serial,
    locationId: record.locationId,
    locationName: record.locationName,
    custodianName: record.custodianName,
    acquiredOn: record.acquiredOn,
    warrantyUntil: record.warrantyUntil,
    status: record.status,
    lampHours: record.lampHours,
    lampLifeHours: record.lampLifeHours,
    notes: record.notes,
    labelCode: record.labelCode,
    warnings: assetWarnings(record, todayIso(now)),
    purchasePriceCents: canSeeCosts ? record.purchasePriceCents : null,
    costs: canSeeCosts ? assetCosts(record.purchasePriceCents, events) : null,
    events: events.map((event) => {
      const description = describeEvent(event.data, event.laborCents, { canSeeCosts }, now);
      const permission = reversalPermission(event);
      return {
        id: event.id,
        at: event.occurredAt.toISOString(),
        actorName: event.actorName,
        title: description.title,
        lines: description.lines,
        reversed: Boolean(event.reversedByEventId),
        canReverse: permission !== null && access.can(permission),
      };
    }),
  });
}
