import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { STOCK_ITEM_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { planStockMovement, type StockMovementInput } from "../../shared/rules/stock";
import { inTransaction } from "../../shared/stores/unit-of-work";

export type MoveStockResult = OperationResult<{ itemId: string; movementId: string; balance: number }>;

// Entrada, saída ou ajuste de contagem. O saldo muda junto com o registro, com o item travado: duas saídas ao mesmo
// tempo não levam o estoque abaixo de zero.
export async function moveStock(access: SectorAccess, itemId: string, input: StockMovementInput): Promise<MoveStockResult> {
  return inTransaction(async (unit) => {
    const item = await unit.lockStockItem(itemId);
    const outside = outsideSector(access, item, STOCK_ITEM_NOT_FOUND);
    if (outside || !item) return outside ?? failure("NOT_FOUND", STOCK_ITEM_NOT_FOUND);
    const plan = planStockMovement(item, input, { canSeeCosts: access.can("viewCosts") });
    if (!plan.success) return plan;
    const movement = await unit.insertStockMovement({ ...plan.data, itemId: item.id, actor: access.viewer });
    await unit.updateStockItem(item.id, { quantity: plan.data.balanceAfter, ...(plan.data.unitCostCents !== null ? { lastUnitCostCents: plan.data.unitCostCents } : {}) });
    return ok({ itemId: item.id, movementId: movement.id, balance: plan.data.balanceAfter });
  });
}
