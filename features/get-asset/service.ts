import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { AssetDetail } from "../../contracts/types";
import type { SectorAccess } from "../../shared/sector-access";
import { ASSET_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { todayIso } from "../../shared/dates";
import { failure, ok } from "../../shared/results";
import { assetDisplayName, assetWarnings, reversalCapability } from "../../shared/rules/assets";
import { assetCosts, describeEvent } from "../../shared/rules/events";
import { findAssetRecord, listAssetEvents } from "../../shared/stores/asset-store";

export type GetAssetResult = OperationResult<AssetDetail>;

// A ficha: dados, avisos e o histórico já descrito para quem está vendo. Valores (compra, mão de obra) só saem
// daqui para quem os vê no setor.
export async function getAsset(access: SectorAccess, assetId: string, now: Date = new Date()): Promise<GetAssetResult> {
  const record = await findAssetRecord(assetId);
  const outside = outsideSector(access, record, ASSET_NOT_FOUND);
  if (outside || !record) return outside ?? failure("NOT_FOUND", ASSET_NOT_FOUND);
  const events = await listAssetEvents(assetId);
  const canSeeCosts = access.can("viewCosts");

  return ok({
    id: record.id,
    sectorId: record.sectorId,
    assetNumber: record.assetNumber,
    name: assetDisplayName(record),
    categoryId: record.categoryId,
    categoryName: record.categoryName,
    tracksLampHours: record.tracksLampHours && access.hasFeature("lamp_hours"),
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
    loanedTo: record.loanedTo,
    loanDueOn: record.loanDueOn,
    notes: record.notes,
    labelCode: record.labelCode,
    warnings: assetWarnings(record, todayIso(now)),
    purchasePriceCents: canSeeCosts ? record.purchasePriceCents : null,
    costs: canSeeCosts ? assetCosts(record.purchasePriceCents, events) : null,
    events: events.map((event) => {
      const description = describeEvent(event.data, event.laborCents, { canSeeCosts }, now);
      const capability = reversalCapability(event);
      return {
        id: event.id,
        at: event.occurredAt.toISOString(),
        actorName: event.actorName,
        title: description.title,
        lines: description.lines,
        reversed: Boolean(event.reversedByEventId),
        canReverse: capability !== null && access.can(capability),
      };
    }),
  });
}
