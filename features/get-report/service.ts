import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import { ASSET_STATUSES, INTERVENTION_LABEL, INTERVENTION_TYPES, RETIRED, STATUS_LABEL, type Count, type SectorReport } from "../../contracts/types";
import type { SectorAccess } from "../../shared/sector-access";
import { todayIso } from "../../shared/dates";
import { REPORT_PERIODS } from "../../shared/links";
import { ok } from "../../shared/results";
import { assetDisplayName } from "../../shared/rules/assets";
import { stockWarning } from "../../shared/rules/stock";
import { listAssetRecords, listEventsSince, type AssetRecord, type SectorEvent } from "../../shared/stores/asset-store";
import { listStockItemRecords, listStockMovementsSince, type SectorMovement, type StockItemRecord } from "../../shared/stores/stock-store";

export type GetReportResult = OperationResult<SectorReport>;

const TOP = 8;

function tally(labels: string[]): Count[] {
  const counts = new Map<string, number>();
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  return [...counts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** Soma ignorando o que não tem valor; null quando nada tem valor. */
function sum(values: (number | null)[]): number | null {
  return values.some((value) => value !== null) ? values.reduce<number>((total, value) => total + (value ?? 0), 0) : null;
}

// Relatório do setor para o administrador: a foto de hoje (equipamentos, empréstimos, estoque) e o que aconteceu no
// período. Registros estornados não contam. Valores só entram se o setor usa o recurso.
export async function getReport(access: SectorAccess, rawDays: number, now: Date = new Date()): Promise<GetReportResult> {
  const periodDays = (REPORT_PERIODS as readonly number[]).includes(rawDays) ? rawDays : REPORT_PERIODS[0];
  const since = new Date(now.getTime() - periodDays * 86_400_000);
  const sectorId = access.sector.id;
  const hasAssets = access.hasFeature("assets");
  const hasStock = access.hasFeature("stock");
  const [records, events, items, movements] = await Promise.all([
    hasAssets ? listAssetRecords(sectorId) : ([] as AssetRecord[]),
    hasAssets ? listEventsSince(sectorId, since) : ([] as SectorEvent[]),
    hasStock ? listStockItemRecords(sectorId) : ([] as StockItemRecord[]),
    hasStock ? listStockMovementsSince(sectorId, since) : ([] as SectorMovement[]),
  ]);
  const today = todayIso(now);
  const valid = events.filter((row) => !row.event.reversedByEventId && row.event.type !== "reversal");
  const inService = records.filter((record) => record.status !== RETIRED);
  const interventions = valid.filter((row) => row.event.type === "intervention");
  const validMovements = movements.filter((row) => !row.movement.reversedByMovementId && row.movement.type !== "reversal");
  const entries = validMovements.filter((row) => row.movement.type === "in");
  const exits = validMovements.filter((row) => row.movement.type === "out");
  const activeItems = items.filter((item) => item.active);

  const serviced = new Map<string, { label: string; count: number }>();
  for (const row of interventions) {
    const entry = serviced.get(row.event.assetId) ?? { label: `${row.assetNumber} · ${assetDisplayName(row)}`, count: 0 };
    entry.count += 1;
    serviced.set(row.event.assetId, entry);
  }
  const withdrawn = new Map<string, { label: string; quantity: number }>();
  for (const row of exits) {
    const entry = withdrawn.get(row.movement.itemId) ?? { label: `${row.itemName} (${row.unit})`, quantity: 0 };
    entry.quantity += -row.movement.delta;
    withdrawn.set(row.movement.itemId, entry);
  }
  const lent = records.filter((record) => record.loanedTo && record.status !== RETIRED);
  const isOverdue = (record: AssetRecord) => Boolean(record.loanDueOn && record.loanDueOn < today);

  return ok({
    periodDays,
    assets: hasAssets
      ? {
          total: inService.length,
          retired: records.length - inService.length,
          registeredInPeriod: valid.filter((row) => row.event.type === "registered").length,
          byStatus: ASSET_STATUSES.map((status) => ({ label: STATUS_LABEL[status], count: records.filter((record) => record.status === status).length })).filter((row) => row.count > 0),
          byCategory: tally(inService.map((record) => record.categoryName)),
          byLocation: tally(inService.map((record) => record.locationName)).slice(0, TOP),
        }
      : null,
    maintenance:
      hasAssets && access.hasFeature("maintenance")
        ? {
            count: interventions.length,
            byType: INTERVENTION_TYPES.map((type) => ({
              label: INTERVENTION_LABEL[type],
              count: interventions.filter((row) => row.event.data.kind === "intervention" && row.event.data.interventionType === type).length,
            })).filter((row) => row.count > 0),
            mostServiced: [...serviced]
              .map(([assetId, entry]) => ({ assetId, ...entry }))
              .sort((a, b) => b.count - a.count)
              .slice(0, TOP),
          }
        : null,
    loans:
      hasAssets && access.hasFeature("loans")
        ? {
            open: lent.length,
            overdue: lent.filter(isOverdue).length,
            lentInPeriod: valid.filter((row) => row.event.type === "lent").length,
            returnedInPeriod: valid.filter((row) => row.event.type === "returned").length,
            openList: lent
              .map((record) => ({ assetId: record.id, label: `${record.assetNumber} · ${assetDisplayName(record)}`, borrower: record.loanedTo ?? "", dueOn: record.loanDueOn, overdue: isOverdue(record) }))
              .sort((a, b) => Number(b.overdue) - Number(a.overdue) || (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999")),
          }
        : null,
    stock: hasStock
      ? {
          items: activeItems.length,
          low: activeItems.filter((item) => stockWarning(item) !== null).length,
          entries: entries.reduce((total, row) => total + row.movement.delta, 0),
          exits: exits.reduce((total, row) => total - row.movement.delta, 0),
          mostWithdrawn: [...withdrawn]
            .map(([itemId, entry]) => ({ itemId, ...entry }))
            .sort((a, b) => b.quantity - a.quantity)
            .slice(0, TOP),
        }
      : null,
    costs: access.can("viewCosts")
      ? {
          purchaseCents: hasAssets ? sum(inService.map((record) => record.purchasePriceCents)) : null,
          laborCents: hasAssets && access.hasFeature("maintenance") ? interventions.reduce((total, row) => total + (row.event.laborCents ?? 0), 0) : null,
          stockValueCents: hasStock ? sum(activeItems.map((item) => (item.lastUnitCostCents === null ? null : item.lastUnitCostCents * item.quantity))) : null,
          stockEntriesCents: hasStock ? sum(entries.map((row) => (row.movement.unitCostCents === null ? null : row.movement.unitCostCents * row.movement.delta))) : null,
        }
      : null,
  });
}
