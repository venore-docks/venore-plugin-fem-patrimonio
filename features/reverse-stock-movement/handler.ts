import "server-only";
import { requireSector } from "../../shared/access";
import { findMovementSectorId } from "../../shared/stores/stock-store";
import { reverseStockMovement, type ReverseStockMovementResult } from "./service";

export async function reverseStockMovementHandler(input: { movementId?: unknown; reason?: unknown }): Promise<ReverseStockMovementResult> {
  const movementId = String(input.movementId ?? "");
  const access = await requireSector({ id: await findMovementSectorId(movementId) }, "moveStock", "Registro não encontrado.");
  if (!access.success) return access;
  return reverseStockMovement(access.data, { movementId, reason: input.reason });
}
