import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { outsideSector } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { planStockReversal } from "../../shared/rules/stock";
import { inTransaction } from "../../shared/stores/unit-of-work";

export type ReverseStockMovementResult = OperationResult<{ itemId: string; movementId: string }>;

const NOT_FOUND = "Registro não encontrado.";

// Estorno de uma movimentação: outro registro, com a quantidade ao contrário. Os dois ficam no histórico.
export async function reverseStockMovement(access: SectorAccess, input: { movementId: string; reason: unknown }): Promise<ReverseStockMovementResult> {
  return inTransaction(async (unit) => {
    const found = await unit.findStockMovement(input.movementId);
    if (!found) return failure("NOT_FOUND", NOT_FOUND);
    const item = await unit.lockStockItem(found.itemId);
    const outside = outsideSector(access, item, NOT_FOUND);
    if (outside || !item) return outside ?? failure("NOT_FOUND", NOT_FOUND);
    // Relido com o item travado: outro estorno do mesmo registro pode ter terminado enquanto esperávamos.
    const movement = await unit.findStockMovement(input.movementId);
    if (!movement) return failure("NOT_FOUND", NOT_FOUND);

    const plan = planStockReversal(item, movement, input.reason);
    if (!plan.success) return plan;
    const reversal = await unit.insertStockMovement({ ...plan.data, itemId: item.id, actor: access.viewer, reversesMovementId: movement.id });
    await unit.updateStockItem(item.id, { quantity: plan.data.balanceAfter });
    await unit.markMovementReversed(movement.id, reversal.id);
    return ok({ itemId: item.id, movementId: reversal.id });
  });
}
