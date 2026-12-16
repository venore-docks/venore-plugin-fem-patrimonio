import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { AssetDetail } from "../../contracts/types";
import type { SectorAccess } from "../../shared/sector-access";
import { ASSET_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { todayIso } from "../../shared/dates";
import { failure, ok } from "../../shared/results";
import { assetDisplayName, assetWarnings, inMaintenance, reversalCapability } from "../../shared/rules/assets";
import { assetCosts, describeEvent } from "../../shared/rules/events";
import { customFieldValues, normalizeCustomDefs, normalizeCustomValues } from "../../shared/rules/custom-fields";
import { findAssetRecord, listAssetEvents } from "../../shared/stores/asset-store";
import { latestAcceptances } from "../../shared/stores/team-store";

export type GetAssetResult = OperationResult<AssetDetail>;

// A ficha: dados, avisos e o histórico já descrito para quem está vendo. Valores (compra, mão de obra) só saem
// daqui para quem os vê no setor.
export async function getAsset(access: SectorAccess, assetId: string, now: Date = new Date()): Promise<GetAssetResult> {
  const record = await findAssetRecord(assetId);
  const outside = outsideSector(access, record, ASSET_NOT_FOUND);
  if (outside || !record) return outside ?? failure("NOT_FOUND", ASSET_NOT_FOUND);
  const usesTerm = access.hasFeature("responsibility_term") && Boolean(record.responsibleEmail);
  const [events, acceptances] = await Promise.all([listAssetEvents(assetId), usesTerm ? latestAcceptances([assetId], record.responsibleEmail as string) : new Map<string, Date>()]);
  const canSeeCosts = access.can("viewCosts");
  const customValues = normalizeCustomValues(record.customValues);
  const accepted = acceptances.get(assetId);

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
    responsibleEmail: record.responsibleEmail,
    responsibleName: record.responsibleName,
    teamId: record.teamId,
    teamName: record.teamName,
    customValues,
    customFields: customFieldValues(normalizeCustomDefs(record.categoryFields), customValues),
    acceptedAt: accepted && (!record.responsibleSince || accepted >= record.responsibleSince) ? accepted.toISOString() : null,
    purchaseSupplierId: record.purchaseSupplierId,
    purchaseSupplierName: record.purchaseSupplierName,
    invoiceNumber: record.invoiceNumber,
    maintenance: inMaintenance(record.status) ? { dueOn: record.maintenanceDueOn, supplierId: record.maintenanceSupplierId, supplierName: record.maintenanceSupplierName, note: record.maintenanceNote } : null,
    acquiredOn: record.acquiredOn,
    warrantyUntil: record.warrantyUntil,
    status: record.status,
    lampHours: record.lampHours,
    lampLifeHours: record.lampLifeHours,
    loanedTo: record.loanedTo,
    loanDueOn: record.loanDueOn,
    notes: record.notes,
    labelCode: record.labelCode,
    legacyTag: record.legacyTag,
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
