import "server-only";
import { requireSector } from "../../shared/access";
import { requireStockItemSector } from "../../shared/asset-access";
import { parseCents } from "../../shared/rules/money";
import { editStockItem, registerStockItem, type SaveStockItemResult, type StockItemForm } from "./service";

export type RegisterStockItemForm = StockItemForm & {
  sector?: unknown;
  /** Quanto já existe na prateleira; entra como a primeira movimentação. */
  initialQuantity?: unknown;
  /** Como a pessoa digitou ("12,50"). */
  unitCost?: unknown;
};

export async function registerStockItemHandler(input: RegisterStockItemForm): Promise<SaveStockItemResult> {
  const access = await requireSector({ slug: String(input.sector ?? "") }, "registerStock");
  if (!access.success) return access;
  return registerStockItem(access.data, { ...input, unitCostCents: parseCents(input.unitCost, 100_000_000) });
}

export type EditStockItemForm = StockItemForm & { itemId?: unknown; active?: unknown };

export async function editStockItemHandler(input: EditStockItemForm): Promise<SaveStockItemResult> {
  const itemId = String(input.itemId ?? "");
  const access = await requireStockItemSector(itemId, "registerStock");
  if (!access.success) return access;
  return editStockItem(access.data, { ...input, itemId });
}
