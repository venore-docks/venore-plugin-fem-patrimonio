import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { StockItemDetail } from "../../contracts/types";
import type { SectorAccess } from "../../shared/sector-access";
import { STOCK_ITEM_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { describeMovement } from "../../shared/rules/stock";
import { findStockItemRecord, listStockMovements } from "../../shared/stores/stock-store";
import { toStockSummary } from "../../shared/views";

export type GetStockItemResult = OperationResult<StockItemDetail>;

// O item com o saldo e todas as movimentações, já descritas para quem está vendo. Custo só sai daqui para quem vê
// valores no setor.
export async function getStockItem(access: SectorAccess, itemId: string): Promise<GetStockItemResult> {
  const record = await findStockItemRecord(itemId);
  const outside = outsideSector(access, record, STOCK_ITEM_NOT_FOUND);
  if (outside || !record) return outside ?? failure("NOT_FOUND", STOCK_ITEM_NOT_FOUND);
  const movements = await listStockMovements(itemId);
  const canSeeCosts = access.can("viewCosts");
  const canMove = access.can("moveStock");

  return ok({
    ...toStockSummary(record),
    sectorId: record.sectorId,
    locationId: record.locationId,
    notes: record.notes,
    lastUnitCostCents: canSeeCosts ? record.lastUnitCostCents : null,
    valueCents: canSeeCosts && record.lastUnitCostCents !== null ? record.lastUnitCostCents * record.quantity : null,
    movements: movements.map((movement) => {
      const description = describeMovement(movement, record.unit, { canSeeCosts });
      return {
        id: movement.id,
        at: movement.occurredAt.toISOString(),
        actorName: movement.actorName,
        title: description.title,
        lines: description.lines,
        balanceAfter: movement.balanceAfter,
        reversed: Boolean(movement.reversedByMovementId),
        canReverse: canMove && movement.type !== "reversal" && !movement.reversedByMovementId,
      };
    }),
  });
}
