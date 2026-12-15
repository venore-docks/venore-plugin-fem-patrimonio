import "server-only";
import { requireStockItemSector } from "../../shared/asset-access";
import { parseCents } from "../../shared/rules/money";
import { moveStock, type MoveStockResult } from "./service";

export type StockMovementForm = {
  itemId?: unknown;
  type?: unknown;
  quantity?: unknown;
  /** Como a pessoa digitou ("12,50"). */
  unitCost?: unknown;
  counterpart?: unknown;
  note?: unknown;
};

export async function moveStockHandler(input: StockMovementForm): Promise<MoveStockResult> {
  const itemId = String(input.itemId ?? "");
  const access = await requireStockItemSector(itemId, "moveStock");
  if (!access.success) return access;
  return moveStock(access.data, itemId, {
    type: input.type,
    quantity: input.quantity,
    unitCostCents: parseCents(input.unitCost, 100_000_000),
    counterpart: input.counterpart,
    note: input.note,
  });
}
